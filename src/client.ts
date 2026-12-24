/**
 * HaexVault Client
 *
 * Main SDK client for extensions running in HaexVault.
 * Supports both native WebView mode (Tauri) and iframe mode (mobile/web).
 */

import type {
  HaexHubConfig,
  HaexHubEvent,
  PermissionResponse,
  DatabasePermissionRequest,
  ExtensionInfo,
  ApplicationContext,
  SearchResult,
  MigrationResult,
  Migration,
  RequestOptions,
} from "./types";
import { DEFAULT_TIMEOUT, ErrorCode, HaexVaultSdkError } from "./types";
import { HAEXSPACE_MESSAGE_TYPES } from "./messages";
import { installConsoleForwarding } from "./polyfills/consoleForwarding";
import type { SqliteRemoteDatabase } from "drizzle-orm/sqlite-proxy";

// Client modules
import { ClientBase } from "./client/base";
import type { ClientConfig, PendingRequest } from "./client/context";
import {
  getExtensionTableName,
  getDependencyTableName as getDependencyTableNameFn,
  parseTableName as parseTableNameFn,
} from "./client/tableName";
import { isInIframe, hasTauri, initNativeMode, initIframeMode } from "./client/init";
import { EXTENSION_COMMANDS } from "./commands";
import { sendPostMessage, sendInvoke, generateRequestId } from "./client/transport";
import {
  createMessageHandler,
  processEvent,
  notifySubscribers,
} from "./client/events";
import { createDrizzleInstance, queryRaw, executeRaw } from "./client/database";
import { HAEXTENSION_EVENTS } from "./events";
import {
  PermissionWaiterRegistry,
  withPermissionRetry,
  permissionKey,
  type PermissionResolvedData,
} from "./client/permissionRetry";

export class HaexVaultSdk extends ClientBase {
  // Configuration
  protected readonly config: ClientConfig;

  // State
  private initialized = false;
  private isNativeWindow = false;
  private requestCounter = 0;
  private _extensionInfo: ExtensionInfo | null = null;
  private _context: ApplicationContext | null = null;
  private _setupCompleted = false;

  // Collections
  private readonly pendingRequests: Map<string, PendingRequest> = new Map();
  private readonly reactiveSubscribers: Set<() => void> = new Set();
  private readonly permissionWaiters = new PermissionWaiterRegistry();

  // Handlers
  private messageHandler: ((event: MessageEvent) => void) | null = null;
  /**
   * MessagePort obtained from the main window during iframe-mode handshake.
   * `null` until `initIframe()` completes successfully. Every outbound
   * request in iframe mode flows through this port; `sendPostMessage` rejects
   * if called before the handshake finishes.
   */
  private hostPort: MessagePort | null = null;

  // Promises
  private readyPromise: Promise<void>;
  private resolveReady!: () => void;
  private rejectReady!: (error: unknown) => void;
  private setupPromise: Promise<void> | null = null;
  private setupHook: (() => Promise<void>) | null = null;

  // Public APIs
  public orm: SqliteRemoteDatabase<Record<string, unknown>> | null = null;

  constructor(config: HaexHubConfig = {}) {
    super();
    this.config = {
      debug: config.debug ?? false,
      timeout: config.timeout ?? DEFAULT_TIMEOUT,
      manifest: config.manifest,
    };

    installConsoleForwarding(this.config.debug);

    // Resolve any request awaiting a permission decision once the host reports
    // the user's choice. Extensions may also subscribe to this event directly.
    this.on(HAEXTENSION_EVENTS.PERMISSION_RESOLVED, (event) => {
      const data = (event as { data?: PermissionResolvedData }).data;
      if (!data) return;
      this.permissionWaiters.resolve(
        permissionKey(data.resourceType, data.action, data.target),
        data.decision === "denied" ? "denied" : "granted"
      );
    });

    this.readyPromise = new Promise((resolve, reject) => {
      this.resolveReady = resolve;
      this.rejectReady = reject;
    });

    // `init()` is async but intentionally not awaited in the constructor.
    // If it throws (e.g. port handshake timeout, Tauri invoke failure), we
    // reject `readyPromise` so callers of `ready()` surface a clear error
    // instead of hanging forever.
    this.init().catch((error) => {
      this.log("Init failed:", error);
      this.rejectReady(error);
    });
  }

  // ==========================================================================
  // Lifecycle
  // ==========================================================================

  public async ready(): Promise<void> {
    return this.readyPromise;
  }

  public get setupCompleted(): boolean {
    return this._setupCompleted;
  }

  public onSetup(setupFn: () => Promise<void>): void {
    if (this.setupHook) {
      throw new Error("Setup hook already registered");
    }
    this.setupHook = setupFn;
  }

  public async setupComplete(): Promise<void> {
    await this.readyPromise;

    if (!this.setupHook || this.setupCompleted) {
      return;
    }

    if (!this.setupPromise) {
      this.setupPromise = this.runSetupAsync();
    }

    return this.setupPromise;
  }

  public destroy(): void {
    // The message handler is installed on the private MessagePort obtained
    // during the PORT_INIT handshake (see initIframeMode), not on `window`.
    // Removing it from `window` is a no-op and leaks the port.
    if (this.messageHandler && this.hostPort) {
      this.hostPort.removeEventListener("message", this.messageHandler);
    }
    if (this.hostPort) {
      this.hostPort.close();
      this.hostPort = null;
    }
    this.messageHandler = null;

    // A request of `init()` may be among them; its rejection reaches `ready()`, which nobody has to await.
    this.readyPromise.catch(() => undefined);
    this.pendingRequests.forEach(({ timeout, reject }) => {
      clearTimeout(timeout);
      reject(new HaexVaultSdkError(ErrorCode.EXTENSION_NOT_INITIALIZED, "errors.client_destroyed"));
    });
    this.pendingRequests.clear();
    this.permissionWaiters.cancelAll();
    this.eventListeners.clear();

    this.initialized = false;
    this.log("HaexVault SDK destroyed");
  }

  // ==========================================================================
  // Properties
  // ==========================================================================

  public get extensionInfo(): ExtensionInfo | null {
    return this._extensionInfo;
  }

  public get context(): ApplicationContext | null {
    return this._context;
  }

  // ==========================================================================
  // Subscriptions
  // ==========================================================================

  public subscribe(callback: () => void): () => void {
    this.reactiveSubscribers.add(callback);
    return () => {
      this.reactiveSubscribers.delete(callback);
    };
  }

  // ==========================================================================
  // Table Name Utilities
  // ==========================================================================

  public getTableName(tableName: string): string {
    return getExtensionTableName(this._extensionInfo, tableName);
  }

  public getDependencyTableName(publicKey: string, extensionName: string, tableName: string): string {
    return getDependencyTableNameFn(publicKey, extensionName, tableName);
  }

  public parseTableName(fullTableName: string): { publicKey: string; extensionName: string; tableName: string } | null {
    return parseTableNameFn(fullTableName);
  }

  // ==========================================================================
  // Database
  // ==========================================================================

  public initializeDatabase<T extends Record<string, unknown>>(schema: T): SqliteRemoteDatabase<T> {
    const db = createDrizzleInstance(schema, this._extensionInfo, this.request.bind(this), this.log.bind(this));
    this.orm = db as SqliteRemoteDatabase<Record<string, unknown>>;
    return db;
  }

  public async query<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    return queryRaw<T>(sql, params, this.request.bind(this), this.config.debug);
  }

  public async select<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
    return this.query<T>(sql, params);
  }

  public async execute(sql: string, params: unknown[] = []): Promise<{ rowsAffected: number; lastInsertId?: number }> {
    return executeRaw(sql, params, this.request.bind(this));
  }

  public async registerMigrationsAsync(extensionVersion: string, migrations: Migration[]): Promise<MigrationResult> {
    return this.database.registerMigrationsAsync(extensionVersion, migrations);
  }

  // ==========================================================================
  // Dependencies
  // ==========================================================================

  public async getDependencies(): Promise<ExtensionInfo[]> {
    return this.request<ExtensionInfo[]>("extensions.getDependencies");
  }

  // ==========================================================================
  // Permissions
  // ==========================================================================

  public async requestDatabasePermission(request: DatabasePermissionRequest): Promise<PermissionResponse> {
    return this.request<PermissionResponse>("permissions.database.request", {
      resource: request.resource,
      operation: request.operation,
      reason: request.reason,
    });
  }

  public async checkDatabasePermission(resource: string, operation: "read" | "write"): Promise<boolean> {
    const response = await this.request<PermissionResponse>("permissions.database.check", { resource, operation });
    return response.status === "granted";
  }

  // ==========================================================================
  // Search
  // ==========================================================================

  public async respondToSearch(requestId: string, results: SearchResult[]): Promise<void> {
    await this.request("search.respond", { requestId, results });
  }

  // ==========================================================================
  // Communication
  // ==========================================================================

  public async request<T = unknown, P = Record<string, unknown>>(
    method: string,
    params?: P,
    options?: RequestOptions
  ): Promise<T> {
    const resolvedParams = (params ?? {}) as Record<string, unknown>;

    // Send the command once. On a PromptRequired error, withPermissionRetry
    // waits for the user's decision and re-invokes `send` — so permission
    // prompts are handled uniformly for every command, transparently.
    const send = (): Promise<T> => {
      if (this.isNativeWindow && hasTauri()) {
        // In native WebView mode, add extension credentials to params
        // These are needed by extension_* commands for permission checks
        // Note: "name" is the standard parameter name used by all extension commands
        const paramsWithCredentials = {
          ...resolvedParams,
          publicKey: this._extensionInfo?.publicKey,
          name: this._extensionInfo?.name,
        };
        return sendInvoke<T>(method, paramsWithCredentials, this.config, this.log.bind(this));
      }

      const requestId = generateRequestId(++this.requestCounter);
      return sendPostMessage<T>(
        method,
        resolvedParams,
        requestId,
        this.config,
        this._extensionInfo,
        this.pendingRequests,
        this.hostPort,
        options?.timeout
      );
    };

    // Note: the decision timeout inside withPermissionRetry is intentionally
    // long (minutes) — independent of the per-request timeout — because it
    // covers how long the user may take to answer the prompt.
    return withPermissionRetry(send, this.permissionWaiters, this.log.bind(this));
  }

  // ==========================================================================
  // Private: Initialization
  // ==========================================================================

  private async init(): Promise<void> {
    if (this.initialized) return;

    // Check iframe mode FIRST before attempting Tauri calls
    // This prevents hanging on Android where __TAURI__ exists but sandboxed iframes can't access it
    if (!isInIframe() && hasTauri()) {
      try {
        await this.initNative();
        return;
      } catch (error) {
        this.log("Tauri commands failed, falling back to iframe mode", error);
      }
    }

    await this.initIframe();
  }

  private async initNative(): Promise<void> {
    const { extensionInfo, context } = await initNativeMode(
      this.log.bind(this),
      this.handleEvent.bind(this),
      (ctx) => {
        this._context = ctx;
        this.notifySubscribersInternal();
      }
    );

    this._extensionInfo = extensionInfo;
    this._context = context;
    this.isNativeWindow = true;
    this.initialized = true;

    this.notifySubscribersInternal();
    this.resolveReady();
  }

  private async initIframe(): Promise<void> {
    this.messageHandler = createMessageHandler(
      this.config,
      this.pendingRequests,
      () => this._extensionInfo,
      this.handleEvent.bind(this)
    );

    const port = await initIframeMode(
      this.config,
      this.log.bind(this),
      this.messageHandler,
    );
    this.hostPort = port;

    // Load extension info from manifest if provided
    if (this.config.manifest) {
      this._extensionInfo = {
        publicKey: this.config.manifest.publicKey,
        name: this.config.manifest.name,
        version: this.config.manifest.version,
        displayName: this.config.manifest.displayName ?? this.config.manifest.name,
      };
      this.notifySubscribersInternal();
    }

    const context = await this.request<ApplicationContext>(EXTENSION_COMMANDS.getContext);
    this.log("Application context received:", context);
    this._context = context;
    this.isNativeWindow = false;
    this.initialized = true;

    this.notifySubscribersInternal();
    this.resolveReady();
  }

  // ==========================================================================
  // Private: Event Handling
  // ==========================================================================

  private handleEvent(event: HaexHubEvent): void {
    processEvent(
      event,
      this.log.bind(this),
      this.eventListeners,
      (ctx) => {
        this._context = ctx;
        this.notifySubscribersInternal();
      },
      (extEvent) => this.handleExternalRequestInternal(extEvent.data),
      (actionEvent) => this.handleActionRequestInternal(actionEvent.data),
      (message) => void this.tools.receive(message)
    );
  }

  /** Sends one MCP message of the tool connection to the host on the port. */
  protected sendMcpMessage(message: Record<string, unknown>): void {
    if (!this.hostPort) {
      this.log("Dropped an MCP message: no host port yet");
      return;
    }
    this.hostPort.postMessage({ type: HAEXSPACE_MESSAGE_TYPES.MCP, message });
  }

  // ==========================================================================
  // Private: Setup
  // ==========================================================================

  private async runSetupAsync(): Promise<void> {
    if (!this.setupHook) return;

    try {
      this.log("[HaexVault] Running setup hook...");
      await this.setupHook();
      this._setupCompleted = true;
      this.log("[HaexVault] Setup completed successfully");
      this.notifySubscribersInternal();
    } catch (error) {
      this.log("[HaexVault] Setup failed:", error);
      throw error;
    }
  }

  // ==========================================================================
  // Private: Utilities
  // ==========================================================================

  private notifySubscribersInternal(): void {
    notifySubscribers(this.reactiveSubscribers);
  }

  protected log(...args: unknown[]): void {
    if (this.config.debug) {
      console.log("[HaexVault SDK]", ...args);
    }
  }
}

/**
 * HaexVault Client
 *
 * Main SDK client for extensions running in HaexVault.
 * Supports both native WebView mode (Tauri) and iframe mode (mobile/web).
 */

import type {
  HaexHubConfig,
  HaexHubEvent,
  EventCallback,
  PermissionResponse,
  DatabasePermissionRequest,
  ExtensionInfo,
  ApplicationContext,
  SearchResult,
  MigrationResult,
  Migration,
  RequestOptions,
} from "./types";
import type { ExternalResponse, ExternalRequestHandler } from "./types/external";
import { DEFAULT_TIMEOUT } from "./types";
import { StorageAPI } from "./api/storage";
import { DatabaseAPI } from "./api/database";
import { FilesystemAPI } from "./api/filesystem";
import { WebAPI } from "./api/web";
import { PermissionsAPI } from "./api/permissions";
import { RemoteStorageAPI } from "./api/remoteStorage";
import { EncryptedFoldersAPI } from "./api/encryptedFolders";
import { LocalSendAPI } from "./api/localsend";
import { SpacesAPI } from "./api/spaces";
import { ShellAPI } from "./api/shell";
import { PasswordsAPI } from "./api/passwords";
import { ContactsAPI } from "./api/contacts";
import { ModelsAPI } from "./api/models";
import { PeersAPI } from "./api/peers";
import { MailAPI } from "./api/mail";
import { NotificationsAPI } from "./api/notifications";
import { BackendAPI } from "./api/backend";
import { TabAPI } from "./api/tab";
import { HeaderAPI } from "./api/header";
import { DialogAPI } from "./api/dialog";
import { OpenersAPI } from "./api/openers";
import { ToolsAPI } from "./api/tools";
import { HAEXSPACE_MESSAGE_TYPES } from "./messages";
import { installConsoleForwarding } from "./polyfills/consoleForwarding";
import type { SqliteRemoteDatabase } from "drizzle-orm/sqlite-proxy";

// Client modules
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
  addEventListener,
  removeEventListener,
  notifySubscribers,
} from "./client/events";
import { createDrizzleInstance, queryRaw, executeRaw } from "./client/database";
import { registerExternalHandler, handleExternalRequest, respondToExternalRequest } from "./client/external";
import { AI_COMMANDS } from "./commands/ai";
import { HAEXTENSION_EVENTS } from "./events";
import {
  PermissionWaiterRegistry,
  withPermissionRetry,
  permissionKey,
  type PermissionResolvedData,
} from "./client/permissionRetry";

export class HaexVaultSdk {
  // Configuration
  private readonly config: ClientConfig;

  // State
  private initialized = false;
  private isNativeWindow = false;
  private requestCounter = 0;
  private _extensionInfo: ExtensionInfo | null = null;
  private _context: ApplicationContext | null = null;
  private _setupCompleted = false;

  // Collections
  private readonly pendingRequests: Map<string, PendingRequest> = new Map();
  private readonly eventListeners: Map<string, Set<EventCallback>> = new Map();
  private readonly externalRequestHandlers: Map<string, ExternalRequestHandler> = new Map();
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
  public readonly storage: StorageAPI;
  public readonly database: DatabaseAPI;
  public readonly filesystem: FilesystemAPI;
  public readonly web: WebAPI;
  public readonly permissions: PermissionsAPI;
  public readonly remoteStorage: RemoteStorageAPI;
  public readonly encryptedFolders: EncryptedFoldersAPI;
  public readonly localsend: LocalSendAPI;
  public readonly spaces: SpacesAPI;
  public readonly shell: ShellAPI;
  public readonly passwords: PasswordsAPI;
  public readonly contacts: ContactsAPI;
  public readonly models: ModelsAPI;
  public readonly peers: PeersAPI;
  public readonly mail: MailAPI;
  public readonly notifications: NotificationsAPI;
  public readonly backend: BackendAPI;
  public readonly tab: TabAPI;
  public readonly header: HeaderAPI;
  public readonly dialog: DialogAPI;
  public readonly openers: OpenersAPI;
  /** Tools the extension offers to the agent of its host (haex-vault spec 018). */
  public readonly tools: ToolsAPI;

  /** Unified action system - register handlers that work for both Bridge and AI requests */
  public readonly actions = {
    register: (action: string, handler: ExternalRequestHandler): (() => void) => {
      return this.onExternalRequest(action, handler);
    },
  };

  constructor(config: HaexHubConfig = {}) {
    this.config = {
      debug: config.debug ?? false,
      timeout: config.timeout ?? DEFAULT_TIMEOUT,
      manifest: config.manifest,
    };

    this.storage = new StorageAPI(this);
    this.database = new DatabaseAPI(this);
    this.filesystem = new FilesystemAPI(this);
    this.web = new WebAPI(this);
    this.permissions = new PermissionsAPI(this);
    this.remoteStorage = new RemoteStorageAPI(this);
    this.encryptedFolders = new EncryptedFoldersAPI(this);
    this.localsend = new LocalSendAPI(this);
    this.spaces = new SpacesAPI(this);
    this.shell = new ShellAPI(this);
    this.passwords = new PasswordsAPI(this);
    this.contacts = new ContactsAPI(this);
    this.models = new ModelsAPI(this);
    this.peers = new PeersAPI(this);
    this.mail = new MailAPI(this);
    this.notifications = new NotificationsAPI(this);
    this.backend = new BackendAPI(this);
    this.tab = new TabAPI(this);
    this.header = new HeaderAPI(this);
    this.dialog = new DialogAPI(this);
    this.openers = new OpenersAPI(this);
    this.tools = new ToolsAPI({
      manifest: () => this.config.manifest,
      send: (message) => this.sendMcpMessage(message),
    });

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

    this.pendingRequests.forEach(({ timeout }) => clearTimeout(timeout));
    this.pendingRequests.clear();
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
  // External Requests
  // ==========================================================================

  public onExternalRequest(action: string, handler: ExternalRequestHandler): () => void {
    return registerExternalHandler(action, handler, this.externalRequestHandlers, this.log.bind(this));
  }

  public async respondToExternalRequest(response: ExternalResponse): Promise<void> {
    await respondToExternalRequest(response, this.request.bind(this));
  }

  // ==========================================================================
  // Events
  // ==========================================================================

  public on(eventType: string, callback: EventCallback): void {
    addEventListener(eventType, callback, this.eventListeners);
  }

  public off(eventType: string, callback: EventCallback): void {
    removeEventListener(eventType, callback, this.eventListeners);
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
      {
        config: this.config,
        state: {
          initialized: this.initialized,
          isNativeWindow: this.isNativeWindow,
          requestCounter: this.requestCounter,
          setupCompleted: this._setupCompleted,
          extensionInfo: this._extensionInfo,
          context: this._context,
          orm: this.orm,
        },
        collections: {
          pendingRequests: this.pendingRequests,
          eventListeners: this.eventListeners,
          externalRequestHandlers: this.externalRequestHandlers,
          reactiveSubscribers: this.reactiveSubscribers,
        },
        promises: {
          readyPromise: this.readyPromise,
          resolveReady: this.resolveReady,
          setupPromise: this.setupPromise,
          setupHook: this.setupHook,
        },
        handlers: {
          messageHandler: this.messageHandler,
        },
      },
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
      {
        config: this.config,
        state: {
          initialized: this.initialized,
          isNativeWindow: this.isNativeWindow,
          requestCounter: this.requestCounter,
          setupCompleted: this._setupCompleted,
          extensionInfo: this._extensionInfo,
          context: this._context,
          orm: this.orm,
        },
        collections: {
          pendingRequests: this.pendingRequests,
          eventListeners: this.eventListeners,
          externalRequestHandlers: this.externalRequestHandlers,
          reactiveSubscribers: this.reactiveSubscribers,
        },
        promises: {
          readyPromise: this.readyPromise,
          resolveReady: this.resolveReady,
          setupPromise: this.setupPromise,
          setupHook: this.setupHook,
        },
        handlers: {
          messageHandler: this.messageHandler,
        },
      },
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
  private sendMcpMessage(message: Record<string, unknown>): void {
    if (!this.hostPort) {
      this.log("Dropped an MCP message: no host port yet");
      return;
    }
    this.hostPort.postMessage({ type: HAEXSPACE_MESSAGE_TYPES.MCP, message });
  }

  private async handleExternalRequestInternal(request: import("./types/external").ExternalRequest): Promise<void> {
    await handleExternalRequest(request, this.externalRequestHandlers, this.respondToExternalRequest.bind(this), this.log.bind(this));
  }

  private async handleActionRequestInternal(request: import("./types/external").ExternalRequest & { source?: string }): Promise<void> {
    await handleExternalRequest(
      request,
      this.externalRequestHandlers,
      async (response) => {
        await this.request(AI_COMMANDS.actionRespond, response as unknown as Record<string, unknown>);
      },
      this.log.bind(this)
    );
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

  private log(...args: unknown[]): void {
    if (this.config.debug) {
      console.log("[HaexVault SDK]", ...args);
    }
  }
}

/**
 * What the client offers extensions besides its lifecycle and transport: the event bus, the handlers
 * for external and AI requests, and one API object per host area. `HaexVaultSdk` extends it.
 */

import type { HaexVaultSdk } from "../client";
import type { EventCallback, RequestOptions } from "../types";
import type { ExternalRequest, ExternalResponse, ExternalRequestHandler } from "../types/external";
import { AI_COMMANDS } from "../commands/ai";
import { StorageAPI } from "../api/storage";
import { DatabaseAPI } from "../api/database";
import { FilesystemAPI } from "../api/filesystem";
import { WebAPI } from "../api/web";
import { PermissionsAPI } from "../api/permissions";
import { RemoteStorageAPI } from "../api/remoteStorage";
import { EncryptedFoldersAPI } from "../api/encryptedFolders";
import { LocalSendAPI } from "../api/localsend";
import { SpacesAPI } from "../api/spaces";
import { ShellAPI } from "../api/shell";
import { PasswordsAPI } from "../api/passwords";
import { ContactsAPI } from "../api/contacts";
import { ModelsAPI } from "../api/models";
import { PeersAPI } from "../api/peers";
import { MailAPI } from "../api/mail";
import { NotificationsAPI } from "../api/notifications";
import { BackendAPI } from "../api/backend";
import { TabAPI } from "../api/tab";
import { HeaderAPI } from "../api/header";
import { DialogAPI } from "../api/dialog";
import { OpenersAPI } from "../api/openers";
import { ToolsAPI } from "../api/tools";
import type { ClientConfig } from "./context";
import { addEventListener, removeEventListener } from "./events";
import { registerExternalHandler, handleExternalRequest, respondToExternalRequest } from "./external";

export abstract class ClientBase {
  protected readonly eventListeners: Map<string, Set<EventCallback>> = new Map();
  protected readonly externalRequestHandlers: Map<string, ExternalRequestHandler> = new Map();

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

  protected abstract readonly config: ClientConfig;

  constructor() {
    // The only subclass is the client itself; the APIs take it by its full type.
    const client = this as unknown as HaexVaultSdk;
    this.storage = new StorageAPI(client);
    this.database = new DatabaseAPI(client);
    this.filesystem = new FilesystemAPI(client);
    this.web = new WebAPI(client);
    this.permissions = new PermissionsAPI(client);
    this.remoteStorage = new RemoteStorageAPI(client);
    this.encryptedFolders = new EncryptedFoldersAPI(client);
    this.localsend = new LocalSendAPI(client);
    this.spaces = new SpacesAPI(client);
    this.shell = new ShellAPI(client);
    this.passwords = new PasswordsAPI(client);
    this.contacts = new ContactsAPI(client);
    this.models = new ModelsAPI(client);
    this.peers = new PeersAPI(client);
    this.mail = new MailAPI(client);
    this.notifications = new NotificationsAPI(client);
    this.backend = new BackendAPI(client);
    this.tab = new TabAPI(client);
    this.header = new HeaderAPI(client);
    this.dialog = new DialogAPI(client);
    this.openers = new OpenersAPI(client);
    this.tools = new ToolsAPI({
      manifest: () => this.config.manifest,
      send: (message) => this.sendMcpMessage(message),
    });
  }

  public abstract request<T = unknown, P = Record<string, unknown>>(
    method: string,
    params?: P,
    options?: RequestOptions
  ): Promise<T>;

  protected abstract log(...args: unknown[]): void;

  /** Sends one MCP message of the tool connection to the host. */
  protected abstract sendMcpMessage(message: Record<string, unknown>): void;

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

  protected async handleExternalRequestInternal(request: ExternalRequest): Promise<void> {
    await handleExternalRequest(request, this.externalRequestHandlers, this.respondToExternalRequest.bind(this), this.log.bind(this));
  }

  protected async handleActionRequestInternal(request: ExternalRequest & { source?: string }): Promise<void> {
    await handleExternalRequest(
      request,
      this.externalRequestHandlers,
      async (response) => {
        await this.request(AI_COMMANDS.actionRespond, response as unknown as Record<string, unknown>);
      },
      this.log.bind(this)
    );
  }
}

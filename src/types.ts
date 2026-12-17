import { HAEXTENSION_EVENTS } from './events';

// Constants
export const DEFAULT_TIMEOUT = 30000; // 30 seconds in milliseconds
export const TABLE_SEPARATOR = "__"; // Separator for table name components: {publicKey}__{extensionName}__{tableName}

/**
 * Build a fully qualified table name for extensions.
 * Use this in Drizzle schemas to create table names at build time.
 *
 * @param publicKey - The extension's public key (from manifest.json)
 * @param extensionName - The extension name (from manifest.json or package.json)
 * @param tableName - The table name (e.g., "users", "items")
 * @returns Fully qualified table name: `{publicKey}__{extensionName}__{tableName}`
 *
 * @example
 * ```typescript
 * import { getTableName } from "@haex-space/vault-sdk";
 * import manifest from "../haextension/manifest.json";
 * import pkg from "../package.json";
 *
 * const tableName = (name: string) =>
 *   getTableName(manifest.publicKey, manifest.name || pkg.name, name);
 *
 * export const users = sqliteTable(tableName("users"), { ... });
 * ```
 */
export function getTableName(
  publicKey: string,
  extensionName: string,
  tableName: string
): string {
  return `${publicKey}${TABLE_SEPARATOR}${extensionName}${TABLE_SEPARATOR}${tableName}`;
}

// Core Protocol Types
export interface HaexHubRequest {
  method: string;
  params: Record<string, unknown>;
  timestamp: number;
}

export interface HaexHubResponse<T = unknown> {
  id: string;
  result?: T;
  error?: HaexVaultSdkErrorData;
}

export interface HaexVaultSdkErrorData {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
}

// Extension Info (loaded from manifest.json at build time)
export interface ExtensionInfo {
  publicKey: string;
  name: string;
  version: string;
  displayName?: string;
  namespace?: string;
}

/**
 * Runtime mode for extension instances.
 * - iframe: Extension runs in an iframe within the main window (all platforms)
 * - webview: Extension runs in a native WebView window (desktop only)
 */
export type ExtensionRuntimeMode = 'iframe' | 'webview';

// Application Context (provided by HaexHub)
export interface ApplicationContext {
  theme: "light" | "dark" | "system";
  locale: string;
  platform:
    | "linux"
    | "macos"
    | "ios"
    | "freebsd"
    | "dragonfly"
    | "netbsd"
    | "openbsd"
    | "solaris"
    | "android"
    | "windows"
    | undefined;
  /** Unique device identifier (UUID) for multi-device sync */
  deviceId: string | undefined;
  /**
   * Colour token values of the host for the colour scheme shown: variable name (with `--`) to CSS
   * colour, for example `{ "--primary": "oklch(0.628 0.137 237)" }`. Data only: the SDK applies
   * nothing; an extension may use it or ignore it. Absent when the host does not send it.
   */
  tokens?: Record<string, string>;
}

// Search Types
export interface SearchQuery {
  query: string;
  filters?: Record<string, unknown>;
  limit?: number;
}

export interface SearchResult {
  id: string;
  title: string;
  description?: string;
  type: string;
  data?: Record<string, unknown>;
  score?: number;
}

// Permission Types
export enum PermissionStatus {
  GRANTED = "granted",
  DENIED = "denied",
  ASK = "ask",
}

export interface PermissionResponse {
  status: PermissionStatus;
  permanent: boolean;
}

/**
 * Permission error codes returned by haex-vault (matches Rust error codes)
 */
export enum PermissionErrorCode {
  /** User has explicitly denied the permission */
  DENIED = 1002,
  /** Permission prompt is required - user has not yet granted or denied */
  PROMPT_REQUIRED = 1004,
}

/**
 * Numeric `code` of an error the host answers a request with
 * (`{ code, message, details? }`), as haex-vault sends it. The permission codes are
 * the same as in {@link PermissionErrorCode}.
 */
export enum HostErrorCode {
  /** A request that cannot be attributed, a blocked path, an unknown frame */
  SECURITY_VIOLATION = 1000,
  NOT_FOUND = 1001,
  /** {@link PermissionErrorCode.DENIED} */
  PERMISSION_DENIED = 1002,
  /** {@link PermissionErrorCode.PROMPT_REQUIRED}: the SDK waits for the answer and retries */
  PERMISSION_PROMPT_REQUIRED = 1004,
  DATABASE = 2000,
  FILESYSTEM = 2001,
  /** Network or provider error; `details.kind` names the kind (e.g. `accessDenied`, `network`, `bucketMissing`) */
  HTTP = 2002,
  SHELL = 2003,
  /** Web or mail server error; a mail call the server refused the login for has `details.kind` `authRefused` (see `isMailAuthRefused`) */
  WEB = 2005,
  MANIFEST = 3000,
  /** Invalid parameters (e.g. a path, an unknown identifier) */
  VALIDATION = 3001,
  /** An entry of an encrypted folder failed its integrity checks and cannot be read */
  ENCRYPTED_DATA_DAMAGED = 3010,
  /** Size, run time, rows or concurrent requests over the host's limit */
  LIMIT_EXCEEDED = 7000,
  /** The method is unknown or deliberately not offered */
  NOT_SUPPORTED = 8000,
  /** The function does not exist on this device or in this build */
  NOT_AVAILABLE = 8001,
  /** The extension is disabled */
  DISABLED = 8002,
}

/**
 * Base interface for permission errors from haex-vault
 */
export interface PermissionErrorBase {
  code: PermissionErrorCode;
  message: string;
  extensionId: string;
  extensionName: string;
  /**
   * Permission kind, e.g. `web`, `remoteStorage` or `encryptedFolder` (target
   * `<storageId>/<folderId>`, actions `read` / `readWrite`).
   */
  resourceType: string;
  target: string;
  action: string;
  /** haex-vault names the permission here: `resourceType`, `action` and `target`. */
  details?: Record<string, unknown>;
}

/**
 * Error returned by haex-vault when a permission has been denied.
 * This occurs when the user has explicitly denied access to a resource.
 * Unlike PermissionPromptError, there is no dialog shown - the permission was already rejected.
 */
export interface PermissionDeniedError extends PermissionErrorBase {
  code: PermissionErrorCode.DENIED;
}

/**
 * Error returned by haex-vault when a permission prompt is required.
 * This occurs when an extension tries to access a resource that requires
 * user approval, and the user has not yet granted or denied the permission.
 */
export interface PermissionPromptError extends PermissionErrorBase {
  code: PermissionErrorCode.PROMPT_REQUIRED;
}

/**
 * Type guard to check if an error is a PermissionDenied error from haex-vault
 * This indicates the user has explicitly denied the permission.
 */
export function isPermissionDeniedError(error: unknown): error is PermissionDeniedError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as PermissionDeniedError).code === PermissionErrorCode.DENIED
  );
}

/**
 * Type guard to check if an error is a PermissionPromptRequired error from haex-vault
 */
export function isPermissionPromptError(error: unknown): error is PermissionPromptError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as PermissionPromptError).code === PermissionErrorCode.PROMPT_REQUIRED
  );
}

/**
 * Type guard to check if an error is any permission-related error (denied or prompt required)
 */
export function isPermissionError(error: unknown): error is PermissionDeniedError | PermissionPromptError {
  return isPermissionDeniedError(error) || isPermissionPromptError(error);
}

// Database Permission (matches Rust DbExtensionPermission)
export interface DatabasePermission {
  extensionId: string;
  resource: string;
  operation: "read" | "write";
  path: string;
}

export interface DatabasePermissionRequest {
  resource: string;
  operation: "read" | "write";
  reason?: string;
}

// Database Types
export interface DatabaseQueryParams {
  query: string;
  params?: unknown[];
}

export interface DatabaseQueryResult {
  rows: unknown[]; // Array of arrays (each row is an array of values)
  columns?: string[]; // Column names in order
  rowsAffected: number;
  lastInsertId?: number;
}

export interface DatabaseExecuteParams {
  statements: string[];
}

// Migration Types
export interface MigrationResult {
  appliedCount: number;
  alreadyAppliedCount: number;
  appliedMigrations: string[];
}

export interface Migration {
  name: string;
  sql: string;
}

export interface DatabaseTableInfo {
  name: string;
  columns: DatabaseColumnInfo[];
}

export interface DatabaseColumnInfo {
  name: string;
  type: string;
  notNull: boolean;
  defaultValue?: unknown;
  primaryKey: boolean;
}

// Event Types
export interface HaexHubEvent {
  type: string;
  data: unknown;
  timestamp: number;
}

// Specific Event Types
export interface ContextChangedEvent extends HaexHubEvent {
  type: typeof HAEXTENSION_EVENTS.CONTEXT_CHANGED;
  data: {
    context: ApplicationContext;
  };
}

export interface SearchRequestEvent extends HaexHubEvent {
  type: typeof HAEXTENSION_EVENTS.SEARCH_REQUEST;
  data: {
    query: SearchQuery;
    requestId: string;
  };
}

/**
 * File change type from native file watcher
 */
export type FileChangeType = 'created' | 'modified' | 'removed' | 'any';

/**
 * File change payload from native file watcher (Tauri event payload).
 * This is the raw payload sent from Rust, without the event wrapper.
 */
export interface FileChangePayload {
  /** The sync rule ID that was affected */
  ruleId: string;
  /** Type of change */
  changeType: FileChangeType;
  /** Relative path of the changed file (if available) */
  path?: string;
}

/**
 * File change event from native file watcher
 */
export interface FileChangeEvent extends HaexHubEvent {
  type: typeof HAEXTENSION_EVENTS.FILE_CHANGED;
  /** The sync rule ID that was affected */
  ruleId: string;
  /** Type of change */
  changeType: FileChangeType;
  /** Relative path of the changed file (if available) */
  path?: string;
}

/**
 * Sync tables updated event (sent after CRDT pull from server)
 * Extensions can listen for this to reload their data when remote changes arrive.
 */
export interface SyncTablesUpdatedEvent extends HaexHubEvent {
  type: typeof HAEXTENSION_EVENTS.SYNC_TABLES_UPDATED;
  data: {
    /** List of table names that were updated */
    tables: string[];
  };
}

/**
 * Result from filtering sync tables by extension permissions.
 * Maps extension ID to the list of table names they are allowed to see.
 */
export interface FilteredSyncTablesResult {
  /** Map of extension_id -> list of tables they are allowed to see */
  extensions: Record<string, string[]>;
}

export type EventCallback = (event: HaexHubEvent) => void;

// Manifest i18n Types
export interface ManifestI18nEntry {
  name?: string | null;
  description?: string | null;
}

// Manifest Types
/** How a tool affects the user's data; the host's approval follows it (haex-vault spec 018). */
export type ManifestToolEffect = "read" | "change" | "destructive";

/**
 * The backend an extension ships: a WebAssembly component in the bundle that the host runs when the
 * extension's frame calls `client.backend.call` (haex-vault spec 110, `contracts/manifest-backend.md`).
 * The bundle check enforces the shape: `component` is a bundle path ending in `.wasm` that names a file of
 * the bundle, `world` has the form `haex:<name>@<major>.<minor>.<patch>`, and every key of `resources` is
 * a positive integer. It does not look inside the component and does not know which interface versions a
 * host supports: the host refuses a component that is not valid or does not fit, and a version it does not
 * list. `resources` is what the extension would like; the host's own limits apply.
 */
export interface BackendBlock {
  /** Path of the component inside the bundle, for example `backend/backend.wasm`. */
  component: string;
  /** The interface version the component was built for, for example `haex:backend@0.1.0`. */
  world: string;
  /** What the extension would like per call. */
  resources?: {
    /** Wall-clock time in milliseconds. */
    wallClockMs?: number;
    /** Memory in MiB. */
    memoryMiB?: number;
    /** CPU, as the host counts it (wasm fuel). */
    fuel?: number;
  };
}

/**
 * A tool an extension offers to the agent of its host, declared in the signed manifest and served
 * by `sdk.tools` (haex-vault spec 018, `contracts/manifest-tools.md`). The bundle check enforces the
 * limits: a name of `[a-z][a-z0-9_]{0,31}`, titles of 1–80 characters, a description of 1–1024,
 * 1–10 examples per language of 1–200 characters each, at most 32 tools. The manifest is canonical
 * JSON without fractions, so the schema holds integers only.
 */
export interface ManifestTool {
  /** Unique within the extension. */
  name: string;
  /** Shown to the user, for example in the install dialog and the approval prompt. */
  title: { de: string; en: string };
  /** For the model: what the tool does and when to use it, in English. */
  description: string;
  /** JSON schema of the input; `type` is always `"object"`. */
  inputSchema: { type: "object" } & Record<string, unknown>;
  effect: ManifestToolEffect;
  /** Sentences a user would ask the tool with; the host matches messages against them. */
  examples: { de: string[]; en: string[] };
}

export interface ExtensionManifest {
  name: string;
  /** Human-readable display name. Falls back to `name` when absent. */
  displayName?: string | null;
  version: string;
  author?: string | null;
  entry?: string | null;
  icon?: string | null;
  publicKey: string;
  /**
   * Permissions the extension declares. Runtime-only kinds such as
   * `encryptedFolder` are granted by the user while the extension runs and
   * can never be declared here: the host refuses such a manifest.
   */
  permissions: {
    database?: any[];
    filesystem?: any[];
    http?: any[];
    shell?: any[];
    /** Reading the host's address book: `{ target: "*" | "<group name>", action?: "read" }`. */
    contacts?: { target: string; action?: "read" }[];
    /** Channels to frames of this extension in other vaults (`client.peers`): `{ target: "*", action?: "connect" }`. */
    peers?: { target: "*"; action?: "connect" }[];
  };
  homepage?: string | null;
  description?: string | null;
  singleInstance?: boolean | null;
  displayMode?: "auto" | "window" | "iframe" | null;
  /**
   * Path to the migrations directory relative to the extension root.
   * Contains Drizzle-style migrations with meta/_journal.json and *.sql files.
   * These migrations will be applied when the extension is installed.
   * Example: "database/migrations"
   */
  migrationsDir?: string | null;
  /**
   * Locale-specific overrides for name, description, etc.
   * Key is locale code (e.g. "de", "en"), value contains localized fields.
   */
  i18n?: Record<string, ManifestI18nEntry> | null;
  /** Tools the extension offers to the agent of its host (haex-vault spec 018). */
  tools?: ManifestTool[] | null;
  /**
   * The kinds of link the extension takes over from its host (haex-vault spec 063), for example
   * `"mail.compose"`: the host offers the extension where a person writes an e-mail. At most 8 entries,
   * each of the form `word.word` in lower case, at most 32 characters. A kind a host does not know is
   * ignored. Registering grants no access.
   */
  openers?: string[] | null;
  /**
   * The backend the extension ships (haex-vault spec 110): a WebAssembly component in the bundle that
   * the host runs when the frame calls `client.backend.call`. Absent or `null`: no backend.
   */
  backend?: BackendBlock | null;
  /**
   * What the host may do with the data the extension keeps only on this device (haex-vault spec 112).
   * Absent or `null`: nothing is declared.
   */
  localData?: ManifestLocalData | null;
}

/**
 * The `localData` block of the extension manifest (haex-vault spec 112, research R6).
 */
export interface ManifestLocalData {
  /**
   * The extension's device-local tables (names ending in `_no_sync`, as the extension's migrations
   * write them, without the host's prefix) that are safe to delete: a cache or anything else the
   * extension makes again when it needs it. The host's page "Data on this device" deletes them
   * like any clearable data, also as part of "delete everything that may be deleted".
   *
   * List only tables the extension rebuilds. Every other device-local table of the extension stays
   * deletable only at the person's own risk, one extension at a time, after a warning that this
   * data may hold keys or state that exists nowhere else. A table that syncs is ignored here. A
   * value that is not a list of strings declares nothing. The block is part of the signed
   * manifest, so only the publisher can declare a table safe.
   */
  clearable?: string[] | null;
}

// Config Types
export interface HaexHubConfig {
  debug?: boolean;
  timeout?: number;
  /** Extension manifest data (auto-injected by framework integrations) */
  manifest?: ExtensionManifest;
}

/** Per-call options for `client.request`. */
export interface RequestOptions {
  /**
   * Milliseconds to wait for the host's answer (iframe mode). Defaults to the
   * client's `timeout`; `null` waits without a deadline, for requests the user
   * answers (dialogs).
   */
  timeout?: number | null;
}

// Web/Fetch Types
export interface WebRequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH" | "HEAD" | "OPTIONS" | "PROPFIND" | "REPORT" | "MKCALENDAR" | "MKCOL" | "COPY" | "MOVE" | "LOCK" | "UNLOCK" | (string & {});
  headers?: Record<string, string>;
  body?: string | ArrayBuffer | Blob;
  timeout?: number;
}

export interface WebResponse {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  body: ArrayBuffer;
  url: string;
}

// Error Codes
export enum ErrorCode {
  // Connection Errors
  TIMEOUT = "TIMEOUT",
  NOT_IN_IFRAME = "NOT_IN_IFRAME",
  UNAUTHORIZED_ORIGIN = "UNAUTHORIZED_ORIGIN",

  // Permission Errors
  PERMISSION_DENIED = "PERMISSION_DENIED",

  // Validation Errors
  INVALID_PUBLIC_KEY = "INVALID_PUBLIC_KEY",
  INVALID_EXTENSION_NAME = "INVALID_EXTENSION_NAME",
  INVALID_TABLE_NAME = "INVALID_TABLE_NAME",
  INVALID_PARAMS = "INVALID_PARAMS",

  // Extension Errors
  EXTENSION_NOT_INITIALIZED = "EXTENSION_NOT_INITIALIZED",
  EXTENSION_INFO_UNAVAILABLE = "EXTENSION_INFO_UNAVAILABLE",

  // API Errors
  METHOD_NOT_FOUND = "METHOD_NOT_FOUND",
  INTERNAL_ERROR = "INTERNAL_ERROR",
  DATABASE_ERROR = "DATABASE_ERROR",
  WEB_ERROR = "WEB_ERROR",
}

// Identity Claim Types
export interface IdentityClaim {
  type: string        // 'email' | 'name' | 'phone' | 'address' | custom
  value: string
  verifiedAt?: string // ISO timestamp, set after server verification
  verifiedBy?: string // server URL that verified this claim
}

export interface ClaimRequirement {
  type: string
  required: boolean
  label?: string      // human-readable description, e.g. "Email for verification"
}

export interface SignedClaimPresentation {
  did: string
  publicKey: string   // Base64 SPKI
  claims: Record<string, string>  // type -> value (only approved claims)
  timestamp: string   // ISO timestamp
  signature: string   // Ed25519 signature over canonical form
}

export class HaexVaultSdkError extends Error {
  constructor(
    public code: ErrorCode,
    public messageKey: string,
    public details?: Record<string, unknown>
  ) {
    super(messageKey);
    this.name = "HaexVaultSdkError";
  }

  /**
   * Get localized error message
   * @param locale - Locale code (e.g., 'en', 'de')
   * @param translations - Translation object
   */
  getLocalizedMessage(
    locale: string = "en",
    translations?: Record<string, Record<string, string>>
  ): string {
    if (!translations || !translations[locale]) {
      return this.messageKey;
    }

    let message = translations[locale][this.messageKey] || this.messageKey;

    // Replace placeholders with details
    if (this.details) {
      Object.entries(this.details).forEach(([key, value]) => {
        message = message.replace(`{${key}}`, String(value));
      });
    }

    return message;
  }

  toJSON() {
    return {
      code: this.code,
      message: this.messageKey,
      details: this.details,
    };
  }
}


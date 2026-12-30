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
 * extension's frame calls `client.backend.call` (haex-vault spec 110, `contracts/manifest-backend.md`), and,
 * if the block or a tool asks for it, without a frame (haex-vault spec 132).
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
  /** The host may run the backend without a page of the extension. Default false. */
  background?: boolean;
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
 * by `sdk.tools` (haex-vault spec 018, `contracts/manifest-tools.md`), or by the backend with
 * `backend: true` (haex-vault spec 132). The bundle check enforces the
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
  /** The extension's backend serves the tool, not `sdk.tools` of a page. Needs a `backend` block. */
  backend?: boolean;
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
   * the host runs when the frame calls `client.backend.call`, in the background, or to serve a tool.
   * Absent or `null`: no backend.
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

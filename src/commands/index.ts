/**
 * Tauri Command Names
 *
 * Central definition of all Tauri invoke command names.
 * These must match the #[tauri::command] function names in Rust.
 *
 * ## Naming Convention
 *
 * Commands follow the pattern: `<context>_<module>_<action>`
 *
 * ### Contexts:
 * - `extension_` - Commands called by extensions (permission-checked)
 * - `webview_extension_` - Legacy WebView-specific commands (being migrated to extension_)
 *
 * ### Examples:
 * - `extension_remote_storage_list_backends` - Extension remote storage command
 * - `extension_database_query` - Extension database query
 * - `extension_filesystem_read_file` - Extension filesystem read
 */

export * from "./database";
export * from "./permissions";
export * from "./web";
export * from "./webStorage";
export * from "./filesystem";
export * from "./externalBridge";
export * from "./extension";
export * from "./remoteStorage";
export * from "./encryptedFolders";
export * from "./localsend";
export * from "./spaces";
export * from "./shell";
export * from "./passwords";
export * from "./contacts";
export * from "./models";
export * from "./peers";
export * from "./mail";
export * from "./notifications";
export * from "./backend";

// Re-export combined TAURI_COMMANDS for backwards compatibility
import { DATABASE_COMMANDS } from "./database";
import { PERMISSIONS_COMMANDS } from "./permissions";
import { WEB_COMMANDS } from "./web";
import { WEB_STORAGE_COMMANDS } from "./webStorage";
import { FILESYSTEM_COMMANDS } from "./filesystem";
import { EXTERNAL_BRIDGE_COMMANDS } from "./externalBridge";
import { EXTENSION_COMMANDS } from "./extension";
import { REMOTE_STORAGE_COMMANDS } from "./remoteStorage";
import { ENCRYPTED_FOLDER_COMMANDS } from "./encryptedFolders";
import { LOCALSEND_COMMANDS } from "./localsend";
import { SPACE_COMMANDS } from "./spaces";
import { SHELL_COMMANDS } from "./shell";
import { PASSWORD_COMMANDS } from "./passwords";
import { CONTACT_COMMANDS } from "./contacts";
import { MODEL_COMMANDS } from "./models";
import { PEER_COMMANDS } from "./peers";
import { MAIL_COMMANDS } from "./mail";
import { NOTIFICATION_COMMANDS } from "./notifications";
import { BACKEND_COMMANDS } from "./backend";

export const TAURI_COMMANDS = {
  database: DATABASE_COMMANDS,
  permissions: PERMISSIONS_COMMANDS,
  web: WEB_COMMANDS,
  webStorage: WEB_STORAGE_COMMANDS,
  filesystem: FILESYSTEM_COMMANDS,
  externalBridge: EXTERNAL_BRIDGE_COMMANDS,
  extension: EXTENSION_COMMANDS,
  remoteStorage: REMOTE_STORAGE_COMMANDS,
  encryptedFolders: ENCRYPTED_FOLDER_COMMANDS,
  localsend: LOCALSEND_COMMANDS,
  spaces: SPACE_COMMANDS,
  shell: SHELL_COMMANDS,
  passwords: PASSWORD_COMMANDS,
  contacts: CONTACT_COMMANDS,
  models: MODEL_COMMANDS,
  peers: PEER_COMMANDS,
  mail: MAIL_COMMANDS,
  notifications: NOTIFICATION_COMMANDS,
  backend: BACKEND_COMMANDS,
} as const;

// Type helper to extract command string literals
export type TauriCommand =
  | (typeof DATABASE_COMMANDS)[keyof typeof DATABASE_COMMANDS]
  | (typeof PERMISSIONS_COMMANDS)[keyof typeof PERMISSIONS_COMMANDS]
  | (typeof WEB_COMMANDS)[keyof typeof WEB_COMMANDS]
  | (typeof WEB_STORAGE_COMMANDS)[keyof typeof WEB_STORAGE_COMMANDS]
  | (typeof FILESYSTEM_COMMANDS)[keyof typeof FILESYSTEM_COMMANDS]
  | (typeof EXTERNAL_BRIDGE_COMMANDS)[keyof typeof EXTERNAL_BRIDGE_COMMANDS]
  | (typeof EXTENSION_COMMANDS)[keyof typeof EXTENSION_COMMANDS]
  | (typeof REMOTE_STORAGE_COMMANDS)[keyof typeof REMOTE_STORAGE_COMMANDS]
  | (typeof ENCRYPTED_FOLDER_COMMANDS)[keyof typeof ENCRYPTED_FOLDER_COMMANDS]
  | (typeof LOCALSEND_COMMANDS)[keyof typeof LOCALSEND_COMMANDS]
  | (typeof SPACE_COMMANDS)[keyof typeof SPACE_COMMANDS]
  | (typeof SHELL_COMMANDS)[keyof typeof SHELL_COMMANDS]
  | (typeof PASSWORD_COMMANDS)[keyof typeof PASSWORD_COMMANDS]
  | (typeof CONTACT_COMMANDS)[keyof typeof CONTACT_COMMANDS]
  | (typeof MODEL_COMMANDS)[keyof typeof MODEL_COMMANDS]
  | (typeof PEER_COMMANDS)[keyof typeof PEER_COMMANDS]
  | (typeof MAIL_COMMANDS)[keyof typeof MAIL_COMMANDS]
  | (typeof NOTIFICATION_COMMANDS)[keyof typeof NOTIFICATION_COMMANDS]
  | (typeof BACKEND_COMMANDS)[keyof typeof BACKEND_COMMANDS];

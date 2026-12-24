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

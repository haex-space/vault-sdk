import type { HaexVaultSdk } from "../client";
import { BACKEND_COMMANDS } from "../commands/backend";

/** Largest payload of a call, once serialized: the host refuses 4 MiB and more. */
const MAX_PAYLOAD_BYTES = 4 * 1024 * 1024;
/** Longest operation name the host accepts. */
const MAX_OPERATION_LENGTH = 128;
/** The code the host uses for a payload it refuses; a call this client refuses before sending uses it too. */
const INVALID_PAYLOAD_CODE = 3001;

/**
 * What kind of failure a backend call ended in. The host names the class in `details.class`; a class a later
 * host adds still arrives, as a plain string.
 */
export type BackendErrorClass =
  | "no_backend"
  | "timeout"
  | "out_of_cpu"
  | "out_of_memory"
  | "result_too_large"
  | "busy"
  | "invalid_payload"
  | "invalid_result"
  | "backend_failure"
  | "cancelled"
  | "permission_denied"
  | (string & {});

/** A backend call that failed. `class` says why, `code` is the host's numeric code. */
export class BackendCallError extends Error {
  /** Why the call failed. (A parameter property cannot be named `class`, so it is assigned here.) */
  public readonly class: BackendErrorClass;

  constructor(
    errorClass: BackendErrorClass,
    public readonly code: number,
    message: string,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "BackendCallError";
    this.class = errorClass;
  }
}

/**
 * The backend of the calling extension: a WebAssembly component in its bundle that the host runs for one call
 * and then drops. It has no rights beyond the extension's own, and it keeps nothing between two calls, so
 * anything to keep goes to the extension's database or storage.
 *
 * A request of the backend that needs a permission the manifest did not declare raises the usual prompt in
 * the extension's name; the call ends, the user answers, and the client repeats the whole call. Make every
 * request that may prompt before the first write, or make the writes idempotent.
 */
export class BackendAPI {
  constructor(private client: HaexVaultSdk) {}

  /**
   * Run `operation` of the backend with `payload` (any JSON value, under 4 MiB once serialized) and return
   * its result. Rejects with a {@link BackendCallError} when the host names a class of failure.
   */
  async call<T = unknown>(operation: string, payload?: unknown): Promise<T> {
    if (typeof operation !== "string" || operation.length === 0 || operation.length > MAX_OPERATION_LENGTH) {
      throw new BackendCallError(
        "invalid_payload",
        INVALID_PAYLOAD_CODE,
        `the operation must be a string of 1 to ${MAX_OPERATION_LENGTH} characters`
      );
    }
    const body = payload ?? null;
    if (new TextEncoder().encode(JSON.stringify(body)).length >= MAX_PAYLOAD_BYTES) {
      throw new BackendCallError("invalid_payload", INVALID_PAYLOAD_CODE, "the payload is 4 MiB or more");
    }
    try {
      return await this.client.request<T>(BACKEND_COMMANDS.call, { operation, payload: body });
    } catch (error) {
      throw asBackendError(error);
    }
  }
}

/** The host's `{code, message, details: {class}}` as a BackendCallError; anything else as it came. */
function asBackendError(error: unknown): unknown {
  if (typeof error !== "object" || error === null) return error;
  const { code, message, details } = error as {
    code?: unknown;
    message?: unknown;
    details?: Record<string, unknown>;
  };
  const errorClass = details?.class;
  if (typeof errorClass !== "string" || typeof code !== "number") return error;
  return new BackendCallError(errorClass, code, typeof message === "string" ? message : errorClass, details);
}

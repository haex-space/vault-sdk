/**
 * Backend Commands
 *
 * An extension may ship a backend: a WebAssembly component in its bundle that the host runs when the
 * extension's frame calls it (haex-vault spec 110). The call goes through the bridge like every other
 * command; the backend itself has no rights beyond the extension's own.
 *
 * Permission: none of its own. A backend request that needs a permission the manifest did not declare
 * raises the usual prompt in the extension's name, and the call is repeated after the answer.
 *
 * Naming convention: `extension_backend_<action>`
 */

export const BACKEND_COMMANDS = {
  /** Run one operation of the extension's backend and return its result. */
  call: "extension_backend_call",
} as const;

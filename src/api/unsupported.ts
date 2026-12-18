/** The host's answer to a method it does not offer. */
const NOT_SUPPORTED = 8000;

/**
 * Whether the host does not offer the method: a MessagePort host answers 8000, Tauri rejects
 * an invoke of a command it does not register with `Command <name> not found` (or, behind
 * its access control, `<name> not allowed. Command not found`).
 */
export function isUnsupported(error: unknown): boolean {
  if ((error as { code?: number } | null)?.code === NOT_SUPPORTED) return true;
  return typeof error === "string" && /\bcommand (\S+ )?not found\b/i.test(error);
}

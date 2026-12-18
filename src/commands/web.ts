/**
 * Web Commands
 *
 * Commands for web operations (fetch, open URLs).
 * These commands are used for both:
 * - Tauri invoke (WebView extensions)
 * - postMessage (iframe extensions)
 *
 * Naming convention: `extension_web_<action>`
 */

export const WEB_COMMANDS = {
  /** Open URL in external browser */
  open: "extension_web_open",
  /** Make HTTP request (bypasses CORS) */
  fetch: "extension_web_fetch",
  /** Open a WebSocket through the host (`web` / `connect`; ws is matched as http, wss as https) */
  socketOpen: "extension_web_socket_open",
  /** Send one message on a socket (the handle is the proof; no permission) */
  socketSend: "extension_web_socket_send",
  /** Acknowledge `web:socket-message` events handed on (backpressure; sent by the SDK itself) */
  socketAck: "extension_web_socket_ack",
  /** Close a socket */
  socketClose: "extension_web_socket_close",
} as const;

export type WebCommand = (typeof WEB_COMMANDS)[keyof typeof WEB_COMMANDS];

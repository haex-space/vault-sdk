import type { HaexVaultSdk } from "../client";
import type { HaexHubEvent } from "../types";
import { WEB_COMMANDS } from "../commands/web";
import { WEB_SOCKET_EVENTS } from "../events";
import { isUnsupported } from "./unsupported";

/** The host's answer to a handle it does not know (closed, or not this frame's). */
const NOT_FOUND = 1001;

/** The most events held for a handle nobody has claimed yet; the host's own window is 32. */
const MAX_EARLY_EVENTS = 64;

export interface WebSocketOptions {
  /** Sub-protocols to offer (at most 16 tokens). */
  protocols?: string[];
  /** Extra request headers of the handshake; the host owns the handshake's own headers. */
  headers?: Record<string, string>;
}

export type SocketErrorReason =
  | "denied"
  | "refused_address"
  | "handshake_failed"
  | "timed_out"
  | "limit"
  | "ack_failed";

export interface HaexSocket {
  /** The sub-protocol the server chose, "" if nothing. */
  readonly protocol: string;
  /** Sends a text message, or a binary one for a `Uint8Array` (at most 256 KiB). */
  send(data: string | Uint8Array): Promise<void>;
  /** Closes the connection; the close event follows once the server answered. */
  close(code?: number, reason?: string): Promise<void>;
  /** A text message arrives as a `string`, a binary one as a `Uint8Array`. Returns the way to stop. */
  onMessage(callback: (data: string | Uint8Array) => void): () => void;
  /** The connection ended; the last event of a socket. */
  onClose(callback: (code: number, reason: string) => void): () => void;
  onError(callback: (reason: SocketErrorReason) => void): () => void;
}

type SocketEvent =
  | { kind: "message"; data: string | Uint8Array }
  | { kind: "close"; code: number; reason: string }
  | { kind: "error"; reason: SocketErrorReason };

interface MessageData {
  handle: string;
  kind: "text" | "binary";
  data: string;
}

/** What one `HaexSocket` holds between the host's events and the extension's listeners. */
class SocketState {
  /** Events not yet handed on, in the order the host sent them. */
  readonly queue: SocketEvent[] = [];
  readonly messageListeners = new Set<(data: string | Uint8Array) => void>();
  readonly closeListeners = new Set<(code: number, reason: string) => void>();
  readonly errorListeners = new Set<(reason: SocketErrorReason) => void>();
  /** Errors nobody listened to yet; handed to the first `onError`. */
  readonly errors: SocketErrorReason[] = [];
  /** The close event was handed on: nothing follows. */
  ended = false;
  /** The close arrived; routing is removed while queued events remain available to listeners. */
  closing = false;
  /** Prevent a listener from recursively draining later queued events. */
  draining = false;

  constructor(
    readonly handle: string,
    readonly protocol: string
  ) {}
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * WebSockets through the host (haex-vault spec 123): the host holds the connection, checks the
 * `web` / `connect` permission for the address (a program on this computer or a device in the
 * network needs a grant of that class) and hands the messages on as events. `open` rejects with
 * the host's error; a permission question (1004) is waited out like `web.fetchAsync` does.
 *
 * Backpressure: the host reads from the server only while this frame has few messages open. The
 * SDK acknowledges every message once the listeners have had it, in one request per socket and
 * task, so an extension that is slow to read slows the server instead of flooding the page.
 * Messages and a close that arrive before the first listener are held and handed on in order when
 * it registers; they are not acknowledged until then, so the host's window bounds what is held. An
 * error is handed on at once, or to the first `onError`; a close comes after the messages before it.
 */
export class WebSocketAPI {
  private readonly sockets = new Map<string, SocketState>();
  /** Events for a handle `open` has not answered yet, as the host's reader may be quicker. */
  private readonly early = new Map<string, SocketEvent[]>();
  private readonly unacknowledged = new Map<string, number>();
  private flushScheduled = false;
  /** The host does not know `extension_web_socket_ack` (it reads without backpressure). */
  private ackUnsupported = false;
  private listening = false;
  private notSupported = false;

  constructor(private readonly sdk: HaexVaultSdk) {}

  /** `false` once a host answered that it has no WebSockets (an older haex-vault, or a backend). */
  get supported(): boolean {
    return !this.notSupported;
  }

  /**
   * The SDK's handlers come before the extension's own, as the shell's do: installed once, before
   * the first `open`, so no event of a socket finds nobody to hold it.
   */
  private listen(): void {
    if (this.listening) return;
    this.listening = true;
    this.sdk.on(WEB_SOCKET_EVENTS.MESSAGE, (event) => this.receive(event, "message"));
    this.sdk.on(WEB_SOCKET_EVENTS.CLOSE, (event) => this.receive(event, "close"));
    this.sdk.on(WEB_SOCKET_EVENTS.ERROR, (event) => this.receive(event, "error"));
  }

  async open(url: string, options: WebSocketOptions = {}): Promise<HaexSocket> {
    this.listen();
    let answer: { handle: string; protocol: string };
    try {
      answer = await this.sdk.request<{ handle: string; protocol: string }>(WEB_COMMANDS.socketOpen, {
        url,
        protocols: options.protocols,
        headers: options.headers,
      });
    } catch (error) {
      if (isUnsupported(error)) this.notSupported = true;
      throw error;
    }
    const state = new SocketState(answer.handle, answer.protocol ?? "");
    this.sockets.set(state.handle, state);
    const held = this.early.get(state.handle);
    if (held) {
      this.early.delete(state.handle);
      for (const event of held) this.take(state, event);
    }
    return this.socketOf(state);
  }

  private receive(event: HaexHubEvent, kind: SocketEvent["kind"]): void {
    const data = event.data as Partial<MessageData & { code: number; reason: string }> | undefined;
    const handle = data?.handle;
    if (typeof handle !== "string") return;
    let parsed: SocketEvent;
    if (kind === "message") {
      const text = data?.kind === "binary";
      if (typeof data?.data !== "string") return;
      parsed = { kind, data: text ? base64ToBytes(data.data) : data.data };
    } else if (kind === "close") {
      parsed = { kind, code: data?.code ?? 1006, reason: data?.reason ?? "" };
    } else {
      parsed = { kind, reason: (data?.reason ?? "handshake_failed") as SocketErrorReason };
    }
    const state = this.sockets.get(handle);
    if (!state) {
      this.hold(handle, parsed);
      return;
    }
    if (state.ended || state.closing) return;
    this.take(state, parsed);
  }

  /** An error goes to the listeners that are there, or waits for the first one; the rest is queued. */
  private take(state: SocketState, event: SocketEvent): void {
    if (state.ended || state.closing) return;
    if (event.kind === "close") {
      state.closing = true;
      this.sockets.delete(state.handle);
    }
    if (event.kind !== "error") {
      state.queue.push(event);
      this.flush(state);
    } else if (state.errorListeners.size > 0) {
      this.deliver([...state.errorListeners], event.reason);
    } else {
      state.errors.push(event.reason);
    }
  }

  private hold(handle: string, event: SocketEvent): void {
    let held = this.early.get(handle);
    if (!held) {
      held = [];
      this.early.set(handle, held);
    }
    if (held.length < MAX_EARLY_EVENTS) held.push(event);
  }

  /**
   * Hands the queued messages and the close on in order, as far as someone listens: each waits for
   * its first listener and holds the ones behind it.
   */
  private flush(state: SocketState): void {
    if (state.draining) return;
    state.draining = true;
    try {
      while (state.queue.length > 0 && !state.ended) {
        const event = state.queue[0]!;
        if (event.kind === "message") {
          if (state.messageListeners.size === 0) return;
          state.queue.shift();
          this.deliver([...state.messageListeners], event.data);
          this.acknowledge(state.handle);
        } else if (event.kind === "close") {
          if (state.closeListeners.size === 0) return;
          state.queue.shift();
          state.ended = true;
          this.deliver([...state.closeListeners], event.code, event.reason);
        } else {
          // Errors never queue (`take`).
          state.queue.shift();
        }
      }
    } finally {
      state.draining = false;
    }
  }

  private deliver<A extends unknown[]>(listeners: Array<(...args: A) => void>, ...args: A): void {
    for (const listener of listeners) {
      try {
        listener(...args);
      } catch (error) {
        console.error("[SDK] a WebSocket listener threw", error);
      }
    }
  }

  /** Counts a message as handed on; the host hears of it once the listeners returned. */
  private acknowledge(handle: string): void {
    if (this.ackUnsupported) return;
    this.unacknowledged.set(handle, (this.unacknowledged.get(handle) ?? 0) + 1);
    if (this.flushScheduled) return;
    this.flushScheduled = true;
    queueMicrotask(() => this.flushAcknowledgements());
  }

  private flushAcknowledgements(): void {
    this.flushScheduled = false;
    const counts = [...this.unacknowledged];
    this.unacknowledged.clear();
    for (const [handle, count] of counts) {
      this.sdk.request(WEB_COMMANDS.socketAck, { handle, count }).catch((error: unknown) => {
        // An older host reads without backpressure; a closed socket needs nothing.
        if (isUnsupported(error)) this.ackUnsupported = true;
        else {
          const state = this.sockets.get(handle);
          if (state) this.take(state, { kind: "error", reason: "ack_failed" });
        }
      });
    }
  }

  private socketOf(state: SocketState): HaexSocket {
    const listen = <T>(set: Set<T>, callback: T): (() => void) => {
      set.add(callback);
      this.flush(state);
      return () => {
        set.delete(callback);
      };
    };
    return {
      protocol: state.protocol,
      send: async (data) => {
        const binary = typeof data !== "string";
        await this.sdk.request(WEB_COMMANDS.socketSend, {
          handle: state.handle,
          kind: binary ? "binary" : "text",
          data: binary ? bytesToBase64(data) : data,
        });
      },
      close: async (code, reason) => {
        if (state.ended || state.closing) return;
        try {
          await this.sdk.request(WEB_COMMANDS.socketClose, { handle: state.handle, code, reason });
        } catch (error) {
          // Closing is idempotent: a socket the host no longer knows is closed.
          if ((error as { code?: number } | null)?.code !== NOT_FOUND) throw error;
        }
      },
      onMessage: (callback) => listen(state.messageListeners, callback),
      onClose: (callback) => listen(state.closeListeners, callback),
      onError: (callback) => {
        state.errorListeners.add(callback);
        for (const reason of state.errors.splice(0)) this.deliver([callback], reason);
        return () => {
          state.errorListeners.delete(callback);
        };
      },
    };
  }
}

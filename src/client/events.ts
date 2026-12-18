/**
 * Event Handling Module
 *
 * Functions for handling messages and events from the parent window (iframe mode)
 * or from Tauri events (native mode).
 */

import { HAEXTENSION_EVENTS, EXTERNAL_EVENTS, WEB_SOCKET_EVENTS } from "../events";
import { WEB_COMMANDS } from "../commands/web";
import { HAEXSPACE_MESSAGE_TYPES } from "../messages";
import type {
  HaexHubResponse,
  HaexHubEvent,
  EventCallback,
  ContextChangedEvent,
  ApplicationContext,
} from "../types";
import type { ExternalRequestEvent } from "../types/external";
import type { ClientConfig, PendingRequest, LogFn } from "./context";

const WEB_SOCKET_COMMANDS: ReadonlySet<string> = new Set(
  Object.values(WEB_COMMANDS).filter((command) => command.includes("socket"))
);

/**
 * Create a message handler for iframe mode.
 *
 * Since SDK 3.0 this runs against a private `MessagePort` (installed after
 * the PORT_INIT handshake in `initIframeMode`). The port is only reachable
 * from whoever holds its pair — the main window — so we no longer need the
 * origin/source checks that the old `window.addEventListener("message")`
 * path required. The port is the trust anchor.
 */
export function createMessageHandler(
  config: ClientConfig,
  pendingRequests: Map<string, PendingRequest>,
  extensionInfo: () => unknown,
  onEvent: (event: HaexHubEvent) => void
): (event: MessageEvent) => void {
  return (event: MessageEvent) => {
    const data = event.data as HaexHubResponse | HaexHubEvent;
    const isWebSocketEvent =
      "type" in data &&
      Object.values(WEB_SOCKET_EVENTS).includes(
        data.type as typeof WEB_SOCKET_EVENTS[keyof typeof WEB_SOCKET_EVENTS]
      );
    const requestMethod = "id" in data ? pendingRequests.get(data.id)?.method : undefined;
    const isWebSocketResponse = requestMethod !== undefined && WEB_SOCKET_COMMANDS.has(requestMethod);
    if (config.debug) {
      console.log("[SDK Debug] ========== Message Received ==========");
      console.log(
        "[SDK Debug] Event data:",
        isWebSocketEvent || isWebSocketResponse
          ? "[WebSocket payload redacted]"
          : event.data
      );
      console.log("[SDK Debug] Extension info loaded:", !!extensionInfo());
      console.log(
        "[SDK Debug] Pending requests count:",
        pendingRequests.size
      );
    }

    // Handle pending request responses
    if ("id" in data && pendingRequests.has(data.id)) {
      if (config.debug) {
        console.log("[SDK Debug] ✅ Found pending request for ID:", data.id);
      }
      const pending = pendingRequests.get(data.id)!;
      clearTimeout(pending.timeout);
      pendingRequests.delete(data.id);

      if (data.error) {
        if (config.debug) {
          console.error("[SDK Debug] ❌ Request failed:", data.error);
        }
        pending.reject(data.error);
      } else {
        if (config.debug) {
          console.log(
            "[SDK Debug] ✅ Request succeeded:",
            pending.method && WEB_SOCKET_COMMANDS.has(pending.method)
              ? "[WebSocket result redacted]"
              : data.result
          );
        }
        pending.resolve(data.result);
      }
      return;
    }

    // Warn about unknown request IDs
    if ("id" in data && !pendingRequests.has(data.id)) {
      if (config.debug) {
        console.warn(
          "[SDK Debug] ⚠️ Received response for unknown request ID:",
          data.id
        );
        console.warn(
          "[SDK Debug] Known IDs:",
          Array.from(pendingRequests.keys())
        );
      }
    }

    // Handle events
    if ("type" in data && data.type) {
      if (config.debug) {
        console.log("[SDK Debug] Event received:", data.type);
      }
      onEvent(data as HaexHubEvent);
    }

    if (config.debug) {
      console.log("[SDK Debug] ========== End Message ==========");
    }
  };
}

/**
 * Process an incoming event
 */
export function processEvent(
  event: HaexHubEvent,
  log: LogFn,
  eventListeners: Map<string, Set<EventCallback>>,
  onContextChanged: (context: ApplicationContext) => void,
  onExternalRequest: (event: ExternalRequestEvent) => void,
  onActionRequest?: (event: ExternalRequestEvent) => void,
  onMcpMessage?: (message: unknown) => void
): void {
  // MCP messages of the tool connection (`sdk.tools`) go to the tools server only
  if (event.type === HAEXSPACE_MESSAGE_TYPES.MCP) {
    onMcpMessage?.((event as unknown as { message?: unknown }).message);
    return;
  }

  // Handle context changes
  if (event.type === HAEXTENSION_EVENTS.CONTEXT_CHANGED) {
    const contextEvent = event as ContextChangedEvent;
    onContextChanged(contextEvent.data.context);
    log("Context updated:", contextEvent.data.context);
  }

  // Handle external requests from authorized clients
  if (event.type === EXTERNAL_EVENTS.REQUEST) {
    const externalEvent = event as ExternalRequestEvent;
    onExternalRequest(externalEvent);
    return; // Don't emit to regular event listeners
  }

  // Handle AI action requests (same handlers, different response route)
  if (event.type === EXTERNAL_EVENTS.ACTION_REQUEST) {
    const actionEvent = event as ExternalRequestEvent;
    if (onActionRequest) {
      onActionRequest(actionEvent);
    }
    return; // Don't emit to regular event listeners
  }

  // Emit to registered listeners
  emitEvent(event, log, eventListeners);
}

/**
 * Emit an event to registered listeners
 */
export function emitEvent(
  event: HaexHubEvent,
  log: LogFn,
  eventListeners: Map<string, Set<EventCallback>>
): void {
  const isWebSocketEvent = Object.values(WEB_SOCKET_EVENTS).includes(
    event.type as typeof WEB_SOCKET_EVENTS[keyof typeof WEB_SOCKET_EVENTS]
  );
  log(
    "emitEvent called with:",
    event.type,
    isWebSocketEvent ? "[WebSocket event payload redacted]" : event
  );
  log("Registered event types:", Array.from(eventListeners.keys()));
  const listeners = eventListeners.get(event.type);
  log("Listeners for", event.type, ":", listeners?.size ?? 0);
  if (listeners) {
    listeners.forEach((callback) => callback(event));
  }
}

/**
 * Register an event listener
 */
export function addEventListener(
  eventType: string,
  callback: EventCallback,
  eventListeners: Map<string, Set<EventCallback>>
): void {
  if (!eventListeners.has(eventType)) {
    eventListeners.set(eventType, new Set());
  }
  eventListeners.get(eventType)!.add(callback);
}

/**
 * Remove an event listener
 */
export function removeEventListener(
  eventType: string,
  callback: EventCallback,
  eventListeners: Map<string, Set<EventCallback>>
): void {
  const listeners = eventListeners.get(eventType);
  if (listeners) {
    listeners.delete(callback);
  }
}

/**
 * Notify all reactive subscribers
 */
export function notifySubscribers(subscribers: Set<() => void>): void {
  subscribers.forEach((callback) => callback());
}

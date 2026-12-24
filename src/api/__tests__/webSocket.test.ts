/**
 * @vitest-environment happy-dom
 *
 * `client.web.socket` end to end: a real HaexVaultSdk in iframe mode, a real MessageChannel
 * standing in for the host (haex-vault spec 123, contracts/sdk-api.md).
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { HaexVaultSdk } from "../../client";
import { HAEXSPACE_MESSAGE_TYPES } from "../../messages";

type Request = { id: string; method: string; params: Record<string, unknown> };
type Answer = { result?: unknown; error?: { code: number; message: string } };

/** Plays the host: answers the context request, records every other one and answers it. */
function startHost(answer: (request: Request) => Answer) {
  const channel = new MessageChannel();
  const requests: Request[] = [];
  channel.port1.addEventListener("message", (event: MessageEvent) => {
    const data = event.data as Partial<Request> & { type?: string };
    if (data.type === HAEXSPACE_MESSAGE_TYPES.PORT_READY || !data.id) return;
    if (data.method === "extension_context_get") {
      channel.port1.postMessage({ id: data.id, result: { theme: "dark", locale: "de", platform: "linux" } });
      return;
    }
    requests.push(data as Request);
    channel.port1.postMessage({ id: data.id, ...answer(data as Request) });
  });
  channel.port1.start();
  const emit = (type: string, data: Record<string, unknown>) =>
    channel.port1.postMessage({ type, data, timestamp: 0 });
  const methods = (name: string) => requests.filter((r) => r.method === name);
  return { channel, requests, emit, methods };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

let sdk: HaexVaultSdk | null = null;

afterEach(() => {
  sdk?.destroy();
  sdk = null;
});

async function connect(host: ReturnType<typeof startHost>): Promise<HaexVaultSdk> {
  Object.defineProperty(window, "top", { configurable: true, get: () => ({}) as Window });
  const client = new HaexVaultSdk();
  window.dispatchEvent(
    new MessageEvent("message", {
      data: { type: HAEXSPACE_MESSAGE_TYPES.PORT_INIT },
      ports: [host.channel.port2],
      source: window.parent,
    }),
  );
  await client.ready();
  return client;
}

const accepting = (request: Request): Answer =>
  request.method === "extension_web_socket_open"
    ? { result: { handle: "h1", protocol: "chat" } }
    : { result: {} };

const message = (data: string, kind = "text", handle = "h1") => ({ handle, kind, data });

describe("client.web.socket", () => {
  it("opens through the host with the options and returns the chosen protocol", async () => {
    const host = startHost(accepting);
    sdk = await connect(host);

    const socket = await sdk.web.socket.open("ws://127.0.0.1:3773/ws", {
      protocols: ["chat"],
      headers: { authorization: "Bearer x" },
    });

    expect(socket.protocol).toBe("chat");
    expect(host.methods("extension_web_socket_open")[0]!.params).toMatchObject({
      url: "ws://127.0.0.1:3773/ws",
      protocols: ["chat"],
      headers: { authorization: "Bearer x" },
    });
  });

  it("delivers a text message as a string and a binary one as bytes, then acknowledges once", async () => {
    const host = startHost(accepting);
    sdk = await connect(host);
    const socket = await sdk.web.socket.open("ws://localhost/ws");
    const heard: Array<string | Uint8Array> = [];
    socket.onMessage((data) => {
      heard.push(data);
      expect(host.methods("extension_web_socket_ack")).toHaveLength(0);
    });

    host.emit("web:socket-message", message("hello"));
    host.emit("web:socket-message", message(btoa("\u0001\u0002"), "binary"));

    const acknowledged = () =>
      host.methods("extension_web_socket_ack").reduce((n, r) => n + (r.params.count as number), 0);
    await vi.waitFor(() => expect(acknowledged()).toBe(2));

    expect(heard[0]).toBe("hello");
    expect(Array.from(heard[1] as Uint8Array)).toEqual([1, 2]);
    const acks = host.methods("extension_web_socket_ack");
    expect(acks.every((r) => r.params.handle === "h1")).toBe(true);
  });

  it("holds messages that come before the first listener and delivers them in order", async () => {
    const host = startHost(accepting);
    sdk = await connect(host);
    const socket = await sdk.web.socket.open("ws://localhost/ws");

    host.emit("web:socket-message", message("one"));
    host.emit("web:socket-message", message("two"));
    host.emit("web:socket-close", { handle: "h1", code: 1000, reason: "bye" });
    await settle();
    expect(host.methods("extension_web_socket_ack"), "nothing is acknowledged before delivery").toHaveLength(0);

    const events: string[] = [];
    socket.onClose((code, reason) => events.push(`close ${code} ${reason}`));
    socket.onMessage((data) => events.push(String(data)));
    await settle();

    expect(events).toEqual(["one", "two", "close 1000 bye"]);
    expect(
      host.methods("extension_web_socket_ack").reduce((n, r) => n + (r.params.count as number), 0),
    ).toBe(2);
  });

  it("holds events that come before open has answered", async () => {
    const host = startHost((request) => {
      if (request.method !== "extension_web_socket_open") return { result: {} };
      // The reader was quicker than the answer.
      host.emit("web:socket-message", message("early"));
      return { result: { handle: "h1", protocol: "" } };
    });
    sdk = await connect(host);

    const socket = await sdk.web.socket.open("ws://localhost/ws");
    const heard: string[] = [];
    socket.onMessage((data) => heard.push(String(data)));
    await settle();

    expect(socket.protocol).toBe("");
    expect(heard).toEqual(["early"]);
  });

  it("keeps the messages of two sockets apart", async () => {
    let n = 0;
    const host = startHost((request) =>
      request.method === "extension_web_socket_open"
        ? { result: { handle: `h${++n}`, protocol: "" } }
        : { result: {} },
    );
    sdk = await connect(host);
    const a = await sdk.web.socket.open("ws://localhost/a");
    const b = await sdk.web.socket.open("ws://localhost/b");
    const heard: string[] = [];
    a.onMessage((data) => heard.push(`a:${data}`));
    b.onMessage((data) => heard.push(`b:${data}`));

    host.emit("web:socket-message", message("x", "text", "h2"));
    host.emit("web:socket-message", message("y", "text", "h1"));
    await settle();

    expect(heard).toEqual(["b:x", "a:y"]);
  });

  it("sends text as it is and bytes as base64, and closes with code and reason", async () => {
    const host = startHost(accepting);
    sdk = await connect(host);
    const socket = await sdk.web.socket.open("ws://localhost/ws");

    await socket.send("ping");
    await socket.send(new Uint8Array([1, 2, 255]));
    await socket.close(1000, "done");

    const sent = host.methods("extension_web_socket_send");
    expect(sent[0]!.params).toEqual({ handle: "h1", kind: "text", data: "ping" });
    expect(sent[1]!.params).toEqual({ handle: "h1", kind: "binary", data: btoa("\u0001\u0002\u00ff") });
    expect(host.methods("extension_web_socket_close")[0]!.params).toMatchObject({
      handle: "h1",
      code: 1000,
      reason: "done",
    });
  });

  it("closing a socket the host no longer knows is not an error, closing an ended one asks nothing", async () => {
    const host = startHost((request) => {
      if (request.method === "extension_web_socket_close") {
        return { error: { code: 1001, message: "not found" } };
      }
      return accepting(request);
    });
    sdk = await connect(host);
    const socket = await sdk.web.socket.open("ws://localhost/ws");
    await expect(socket.close()).resolves.toBeUndefined();

    socket.onClose(() => {});
    host.emit("web:socket-close", { handle: "h1", code: 1006, reason: "" });
    await settle();
    await socket.close();
    expect(host.methods("extension_web_socket_close")).toHaveLength(1);
  });

  it("hands an error on at once, or to the first listener", async () => {
    const host = startHost(accepting);
    sdk = await connect(host);
    const socket = await sdk.web.socket.open("ws://localhost/ws");
    host.emit("web:socket-error", { handle: "h1", reason: "limit" });
    await settle();

    const reasons: string[] = [];
    socket.onError((reason) => reasons.push(reason));
    expect(reasons).toEqual(["limit"]);
    host.emit("web:socket-error", { handle: "h1", reason: "timed_out" });
    await settle();
    expect(reasons).toEqual(["limit", "timed_out"]);
  });

  it("a listener that stops no longer hears, and one that throws does not stop the others", async () => {
    const host = startHost(accepting);
    sdk = await connect(host);
    const socket = await sdk.web.socket.open("ws://localhost/ws");
    const heard: string[] = [];
    const stop = socket.onMessage((data) => heard.push(`first:${data}`));
    socket.onMessage(() => {
      throw new Error("boom");
    });
    socket.onMessage((data) => heard.push(`third:${data}`));

    host.emit("web:socket-message", message("one"));
    await settle();
    stop();
    host.emit("web:socket-message", message("two"));
    await settle();

    expect(heard).toEqual(["first:one", "third:one", "third:two"]);
  });

  it("rejects with the host's error, and reports no support from a host without sockets", async () => {
    const host = startHost(() => ({ error: { code: 8000, message: "not supported" } }));
    sdk = await connect(host);
    expect(sdk.web.socket.supported).toBe(true);

    await expect(sdk.web.socket.open("ws://localhost/ws")).rejects.toMatchObject({ code: 8000 });

    expect(sdk.web.socket.supported).toBe(false);
  });

  it("stops acknowledging when the host does not know the method", async () => {
    const host = startHost((request) =>
      request.method === "extension_web_socket_ack"
        ? { error: { code: 8000, message: "not supported" } }
        : accepting(request),
    );
    sdk = await connect(host);
    const socket = await sdk.web.socket.open("ws://localhost/ws");
    socket.onMessage(() => {});

    host.emit("web:socket-message", message("one"));
    await settle();
    host.emit("web:socket-message", message("two"));
    await settle();

    expect(host.methods("extension_web_socket_ack")).toHaveLength(1);
  });
});

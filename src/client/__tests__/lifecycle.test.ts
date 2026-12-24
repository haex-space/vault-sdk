/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { connectedAsync, destroySdk, sdk } from "../../api/__tests__/iframeHost";
import { HAEXTENSION_EVENTS } from "../../events";
import { ErrorCode, PermissionErrorCode, type ApplicationContext } from "../../types";
import { initNativeMode } from "../init";
import { sendPostMessage } from "../transport";
import type { PendingRequest } from "../context";

afterEach(() => {
  destroySdk();
  delete (window as unknown as { __TAURI__?: unknown }).__TAURI__;
});

describe("destroy()", () => {
  it("rejects the requests that still wait for an answer", async () => {
    const host = await connectedAsync();
    const received = host.nextRequest();
    const pending = sdk!.request("some_command");
    await received;
    sdk!.destroy();
    await expect(pending).rejects.toMatchObject({ code: ErrorCode.EXTENSION_NOT_INITIALIZED });
  });

  it("rejects the requests that wait for a permission decision", async () => {
    const host = await connectedAsync();
    const received = host.nextRequest();
    const pending = sdk!.request("some_command");
    const prompt = {
      code: PermissionErrorCode.PROMPT_REQUIRED,
      message: "permission prompt required",
      resourceType: "web",
      action: "get",
      target: "*",
    };
    host.channel.port1.postMessage({ id: (await received).id, error: prompt });
    // The answer has arrived once the request itself is no longer pending.
    const { pendingRequests } = sdk as unknown as { pendingRequests: Map<string, PendingRequest> };
    await vi.waitFor(() => expect(pendingRequests.size).toBe(0));
    sdk!.destroy();
    await expect(pending).rejects.toMatchObject({ code: PermissionErrorCode.PROMPT_REQUIRED });
  });
});

describe("sendPostMessage", () => {
  it("leaves nothing pending when the params cannot be cloned", async () => {
    const pending = new Map<string, PendingRequest>();
    const { port1, port2 } = new MessageChannel();
    const config = { debug: false, timeout: 30_000 };
    await expect(
      sendPostMessage("some_command", { callback: () => undefined }, "req_1", config, null, pending, port1, null)
    ).rejects.toThrow();
    expect(pending.size).toBe(0);
    port1.close();
    port2.close();
  });
});

describe("initNativeMode", () => {
  it("returns the context that changed while the listeners were registered", async () => {
    const before = { theme: "light", locale: "en" } as ApplicationContext;
    const after = { theme: "dark", locale: "de" } as ApplicationContext;
    const listen = async (event: string, handler: (event: { payload: unknown }) => void) => {
      if (event === HAEXTENSION_EVENTS.CONTEXT_CHANGED) handler({ payload: { context: after } });
      return () => undefined;
    };
    const invoke = async (command: string) => (command === "extension_context_get" ? before : { name: "n" });
    (window as unknown as { __TAURI__: unknown }).__TAURI__ = { core: { invoke }, event: { listen } };
    const onContextChange = vi.fn();
    const { context } = await initNativeMode(() => undefined, () => undefined, onContextChange);
    expect(context).toEqual(after);
    expect(onContextChange).toHaveBeenCalledWith(after);
  });
});

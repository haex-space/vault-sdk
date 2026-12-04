/**
 * @vitest-environment happy-dom
 *
 * `client.backend.call` end to end: a real HaexVaultSdk in iframe mode, a real MessageChannel standing in for
 * the host, no mocks of either.
 */

import { afterEach, describe, expect, it } from "vitest";
import { HAEXTENSION_EVENTS } from "../../events";
import { PermissionErrorCode } from "../../types";
import { BackendCallError } from "../backend";
import { connectedAsync, destroySdk, sdk } from "./iframeHost";

afterEach(destroySdk);

const MIB = 1024 * 1024;

describe("client.backend.call", () => {
  it("sends extension_backend_call with the operation and the payload and returns the result", async () => {
    const host = await connectedAsync();
    const pending = sdk!.backend.call("parse", { text: "a b" });
    const request = await host.nextRequest();
    expect(request).toMatchObject({
      method: "extension_backend_call",
      params: { operation: "parse", payload: { text: "a b" } },
    });
    host.channel.port1.postMessage({ id: request.id, result: { words: 2 } });
    await expect(pending).resolves.toEqual({ words: 2 });
  });

  it("sends null when the call has no payload", async () => {
    const host = await connectedAsync();
    const pending = sdk!.backend.call("ping");
    const request = await host.nextRequest();
    expect(request.params).toEqual({ operation: "ping", payload: null });
    host.channel.port1.postMessage({ id: request.id, result: "pong" });
    await expect(pending).resolves.toBe("pong");
  });

  it("repeats the call after the user answers the prompt of the backend's request", async () => {
    const host = await connectedAsync();
    const pending = sdk!.backend.call("parse", { text: "x" });
    const first = await host.nextRequest();
    host.channel.port1.postMessage({
      id: first.id,
      error: {
        code: PermissionErrorCode.PROMPT_REQUIRED,
        message: "permission prompt required",
        extensionId: "ext-1",
        extensionName: "Probe",
        resourceType: "web",
        action: "fetch",
        target: "example.com",
      },
    });
    const retry = host.nextRequest();
    await new Promise((resolve) => setTimeout(resolve, 20));
    host.channel.port1.postMessage({
      type: HAEXTENSION_EVENTS.PERMISSION_RESOLVED,
      data: { resourceType: "web", action: "fetch", target: "example.com", decision: "granted" },
      timestamp: Date.now(),
    });
    const second = await retry;
    expect(second).toMatchObject({ method: "extension_backend_call", params: first.params });
    host.channel.port1.postMessage({ id: second.id, result: "done" });
    await expect(pending).resolves.toBe("done");
  });

  it.each([
    ["no_backend", 8001],
    ["timeout", 7000],
    ["out_of_cpu", 7000],
    ["out_of_memory", 7000],
    ["result_too_large", 7000],
    ["busy", 7000],
    ["invalid_payload", 3001],
    ["invalid_result", 3001],
    ["backend_failure", 3100],
    ["cancelled", 3101],
    ["permission_denied", 1002],
  ])("rejects with a BackendCallError of class %s (code %i)", async (errorClass, code) => {
    const host = await connectedAsync();
    const pending = sdk!.backend.call("parse", {});
    const request = await host.nextRequest();
    host.channel.port1.postMessage({
      id: request.id,
      error: { code, message: `the host says ${errorClass}`, details: { class: errorClass } },
    });
    const error = await pending.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BackendCallError);
    expect(error).toMatchObject({ class: errorClass, code, message: `the host says ${errorClass}` });
  });

  it("passes an error without a class on as the client gives it", async () => {
    const host = await connectedAsync();
    const pending = sdk!.backend.call("parse", {});
    const request = await host.nextRequest();
    host.channel.port1.postMessage({ id: request.id, error: { code: 8002, message: "disabled" } });
    const error = await pending.catch((e: unknown) => e);
    expect(error).not.toBeInstanceOf(BackendCallError);
    expect(error).toMatchObject({ code: 8002, message: "disabled" });
  });

  it("rejects a payload of 4 MiB or more before sending, with the class invalid_payload", async () => {
    const host = await connectedAsync();
    let sent = false;
    void host.nextRequest().then(() => {
      sent = true;
    });
    const error = await sdk!.backend.call("parse", { text: "x".repeat(4 * MIB) }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BackendCallError);
    expect(error).toMatchObject({ class: "invalid_payload", code: 3001 });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(sent).toBe(false);
  });

  it.each([
    ["missing", undefined],
    ["empty", ""],
    ["not a string", 5],
    ["longer than 128 characters", "x".repeat(129)],
  ])("rejects an operation that is %s before sending, with the class invalid_payload", async (_why, operation) => {
    const host = await connectedAsync();
    let sent = false;
    void host.nextRequest().then(() => {
      sent = true;
    });
    const error = await sdk!.backend.call(operation as unknown as string, {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(BackendCallError);
    expect(error).toMatchObject({ class: "invalid_payload", code: 3001 });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(sent).toBe(false);
  });

  it("accepts an operation of exactly 128 characters", async () => {
    const host = await connectedAsync();
    const pending = sdk!.backend.call("x".repeat(128), {});
    const request = await host.nextRequest();
    expect(request.params.operation).toBe("x".repeat(128));
    host.channel.port1.postMessage({ id: request.id, result: null });
    await expect(pending).resolves.toBeNull();
  });
});

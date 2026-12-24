import { describe, expect, it, vi } from "vitest";
import { handleExternalRequest, registerExternalHandler } from "../external";
import type { ExternalRequest, ExternalRequestHandler } from "../../types/external";

const log = () => undefined;
const request = { requestId: "r1", action: "get-items", publicKey: "key", payload: {} } as unknown as ExternalRequest;

describe("external request handlers", () => {
  it("an old unregister function leaves the newer handler in place", () => {
    const handlers = new Map<string, ExternalRequestHandler>();
    const older = vi.fn();
    const newer = vi.fn();
    const removeOlder = registerExternalHandler("get-items", older, handlers, log);
    const removeNewer = registerExternalHandler("get-items", newer, handlers, log);

    removeOlder();
    expect(handlers.get("get-items")).toBe(newer);
    removeNewer();
    expect(handlers.has("get-items")).toBe(false);
  });

  it("does not reject when the host cannot be answered at all", async () => {
    const handlers = new Map<string, ExternalRequestHandler>([
      ["get-items", async () => ({ requestId: "r1", success: true })],
    ]);
    const respond = vi.fn().mockRejectedValue(new Error("port closed"));
    await expect(handleExternalRequest(request, handlers, respond, log)).resolves.toBeUndefined();
    // The second attempt reports the failure, e.g. for a result that cannot be cloned.
    expect(respond).toHaveBeenLastCalledWith({ requestId: "r1", success: false, error: "port closed" });
  });
});

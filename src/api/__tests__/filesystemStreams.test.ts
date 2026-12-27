/**
 * @vitest-environment happy-dom
 *
 * Streams (haex-vault spec 109): the method names, parameters and answers of
 * the bridge, pinned at haex-space/haex-vault@7ee8a9927d2a4d55f692eaf36fa272809b418492:
 * specs/109-extension-file-streaming/contracts/bridge-methods.md
 */

import { afterEach, describe, expect, it } from "vitest";
import { connectedAsync, destroySdk, sdk } from "./iframeHost";

afterEach(destroySdk);

async function exchangeAsync<T>(start: () => Promise<T>, result: unknown) {
  const host = await connectedAsync();
  const nextRequest = host.nextRequest();
  const pending = start();
  const request = await nextRequest;
  host.channel.port1.postMessage({ id: request.id, result });
  return { request, answer: await pending };
}

describe("client.filesystem streams", () => {
  it("opens a stream and returns its address", async () => {
    const result = { streamId: "s1", url: "haex-stream://s1", size: 42, mimeType: "application/zip" };
    const { request, answer } = await exchangeAsync(() => sdk!.filesystem.openStream("/roms/a.zip"), result);
    expect(request.method).toBe("extension_filesystem_open_stream");
    expect(request.params).toEqual({ path: "/roms/a.zip" });
    expect(answer).toEqual(result);
  });

  it("closes a stream", async () => {
    const { request, answer } = await exchangeAsync(() => sdk!.filesystem.closeStream("s1"), null);
    expect(request.method).toBe("extension_filesystem_close_stream");
    expect(request.params).toEqual({ streamId: "s1" });
    expect(answer).toBeUndefined();
  });
});

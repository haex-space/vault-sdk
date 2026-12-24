import * as fs from "fs/promises";
import * as os from "os";
import * as path from "path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { writeKeypairAsync } from "../keypair";

let dir: string;
beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), "haex-keypair-"));
});
afterEach(() => fs.rm(dir, { recursive: true }));

describe("writeKeypairAsync", () => {
  it("writes both keys, the private one for its owner only", async () => {
    const publicKey = await writeKeypairAsync(path.join(dir, "new"));
    expect(await fs.readFile(path.join(dir, "new/public.key"), "utf-8")).toBe(publicKey);
    if (process.platform !== "win32") {
      expect((await fs.stat(path.join(dir, "new/private.key"))).mode & 0o777).toBe(0o600);
    }
  });

  it("refuses to replace a private key and leaves both files alone", async () => {
    await writeKeypairAsync(dir);
    const read = () => Promise.all(["public.key", "private.key"].map((f) => fs.readFile(path.join(dir, f), "utf-8")));
    const before = await read();
    await expect(writeKeypairAsync(dir)).rejects.toThrow("already exists");
    expect(await read()).toEqual(before);
  });
});

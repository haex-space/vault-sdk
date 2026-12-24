import * as fs from "fs/promises";
import * as path from "path";
import { ExtensionSigner } from "~/crypto/signing";

/**
 * Writes a new signing keypair to `keyDir` and returns the public key. Never replaces a private key:
 * it is the extension's identity, and losing it means no update can be signed again.
 */
export async function writeKeypairAsync(keyDir: string): Promise<string> {
  const { publicKey, privateKey } = await ExtensionSigner.generateKeypair();
  await fs.mkdir(keyDir, { recursive: true });
  const privateKeyPath = path.join(keyDir, "private.key");
  try {
    await fs.writeFile(privateKeyPath, privateKey, { flag: "wx", mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") {
      throw new Error(`${privateKeyPath} already exists; move it away first if you really want a new identity`, {
        cause: error,
      });
    }
    throw error;
  }
  await fs.writeFile(path.join(keyDir, "public.key"), publicKey);
  return publicKey;
}

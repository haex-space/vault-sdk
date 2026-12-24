/**
 * The bundle format as the test vectors need it: test-only keys, JCS, a zip writer that can also write malformed
 * archives, and the signed bundle. Like the generator it uses only Node built-ins and none of `src/`.
 */
import { createHash, createPrivateKey, createPublicKey, sign } from "node:crypto";
import { deflateRawSync, crc32 } from "node:zlib";

export const FORMAT = "haextension-bundle/2";
export const MANIFEST = "haextension/manifest.json";
export const SIGNATURE = "haextension/signature.json";
export const MAX_RATIO = 200;

// ---------------------------------------------------------------------------
// Test-only keys
// ---------------------------------------------------------------------------

export const PKCS8_ED25519_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");
export const sha256 = (data) => createHash("sha256").update(data).digest();

export function testKey(label) {
  const seedText = `haextension-bundle/2 test vectors only, never use for real signing: ${label}`;
  const der = Buffer.concat([PKCS8_ED25519_PREFIX, sha256(Buffer.from(seedText, "utf8"))]);
  const privateKey = createPrivateKey({ key: der, format: "der", type: "pkcs8" });
  const spki = createPublicKey(privateKey).export({ format: "der", type: "spki" });
  return { label, seedText, privateKey, publicKey: spki.subarray(-32).toString("hex") };
}

export const KEY_A = testKey("A");
export const KEY_B = testKey("B");

// ---------------------------------------------------------------------------
// Restricted JCS (ASCII keys, safe integers, no floats) — sorted keys, no spaces
// ---------------------------------------------------------------------------

export function jcs(value) {
  if (value === null || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) throw new Error(`not a safe integer: ${value}`);
    return String(value);
  }
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(jcs).join(",")}]`;
  const keys = Object.keys(value).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${jcs(value[k])}`).join(",")}}`;
}

// ---------------------------------------------------------------------------
// Low-level zip writer (supports the malformations the bad vectors need)
// ---------------------------------------------------------------------------

export const DOS_DATE_1980_01_01 = (0 << 9) | (1 << 5) | 1;
export const UNIX_REGULAR_FILE = 0o100644;

/** Deflate when it saves space and keeps the ratio within the limit, otherwise store. */
export function chooseMethod(data) {
  if (data.length === 0) return 0;
  const deflated = deflateRawSync(data, { level: 9 });
  return deflated.length < data.length && data.length <= deflated.length * MAX_RATIO ? 8 : 0;
}

/**
 * entries: { name: string, data: Buffer, method?: 0|8, mode?: number, declaredSize?: number, localMethod?: number,
 *            gapBefore?: Buffer, dataDescriptor?: boolean, localExtra?: Buffer, centralExtra?: Buffer,
 *            utf8Flag?: boolean, payloadSuffix?: Buffer }
 * options: { comment?: Buffer, gapBeforeCentral?: Buffer }
 */
export function writeZip(entries, { comment = Buffer.alloc(0), gapBeforeCentral = Buffer.alloc(0) } = {}) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const method = entry.method ?? chooseMethod(entry.data);
    const deflated = method === 8 ? deflateRawSync(entry.data, { level: 9 }) : entry.data;
    const payload = entry.payloadSuffix ? Buffer.concat([deflated, entry.payloadSuffix]) : deflated;
    const size = entry.declaredSize ?? entry.data.length;
    const crc = crc32(entry.data);
    const mode = entry.mode ?? UNIX_REGULAR_FILE;
    const flags = (entry.utf8Flag === false ? 0 : 0x0800) | (entry.dataDescriptor ? 0x0008 : 0);
    const localExtra = entry.localExtra ?? Buffer.alloc(0);
    const centralExtra = entry.centralExtra ?? Buffer.alloc(0);
    const gap = entry.gapBefore ?? Buffer.alloc(0);
    offset += gap.length;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(entry.localMethod ?? method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(DOS_DATE_1980_01_01, 12);
    // With a data descriptor, CRC-32 and sizes follow the data instead.
    local.writeUInt32LE(entry.dataDescriptor ? 0 : crc, 14);
    local.writeUInt32LE(entry.dataDescriptor ? 0 : payload.length, 18);
    local.writeUInt32LE(entry.dataDescriptor ? 0 : size, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(localExtra.length, 28);
    const descriptor = Buffer.alloc(entry.dataDescriptor ? 16 : 0);
    if (entry.dataDescriptor) {
      descriptor.writeUInt32LE(0x08074b50, 0);
      descriptor.writeUInt32LE(crc, 4);
      descriptor.writeUInt32LE(payload.length, 8);
      descriptor.writeUInt32LE(size, 12);
    }
    locals.push(gap, local, name, localExtra, payload, descriptor);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE((3 << 8) | 20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(DOS_DATE_1980_01_01, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(size, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(centralExtra.length, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(((mode << 16) | (entry.name.endsWith("/") ? 0x10 : 0)) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name, centralExtra);

    offset += local.length + name.length + localExtra.length + payload.length + descriptor.length;
  }
  offset += gapBeforeCentral.length;
  const centralDir = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDir.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(comment.length, 20);
  return Buffer.concat([...locals, gapBeforeCentral, centralDir, end, comment]);
}

// ---------------------------------------------------------------------------
// Bundle builder
// ---------------------------------------------------------------------------

export const byPathBytes = (a, b) => Buffer.compare(Buffer.from(a.path, "utf8"), Buffer.from(b.path, "utf8"));
export const file = (path, data) => ({ path, data: Buffer.isBuffer(data) ? data : Buffer.from(data, "utf8") });

/**
 * Builds a correctly signed v2 bundle, then lets `tamper` change the archive
 * entries after signing.
 *
 * files:        app files (without the two control files)
 * manifest:     object (written as JCS) or raw Buffer (written verbatim)
 * key:          signing key; its public key goes into signature.json
 * tamper:       (entries) => entries, applied to the zip entries after signing
 */
export function buildBundle({ files, manifest, key = KEY_A, tamper = (entries) => entries, zipOptions }) {
  const manifestBytes = Buffer.isBuffer(manifest) ? manifest : Buffer.from(jcs(manifest), "utf8");
  const listed = [...files, file(MANIFEST, manifestBytes)].sort(byPathBytes);
  const body = {
    files: listed.map((f) => ({ path: f.path, sha256: sha256(f.data).toString("hex"), size: f.data.length })),
    format: FORMAT,
    publicKey: key.publicKey,
  };
  const message = Buffer.from(`${FORMAT}\n${jcs(body)}`, "utf8");
  const signature = sign(null, message, key.privateKey).toString("hex");
  const signatureFile = file(SIGNATURE, jcs({ ...body, signature }));
  const entries = [...listed, signatureFile].sort(byPathBytes).map((f) => ({ name: f.path, data: f.data }));
  return writeZip(tamper(entries), zipOptions);
}

export const replaceEntry = (name, data) => (entries) =>
  entries.map((e) => (e.name === name ? { ...e, data: Buffer.from(data, "utf8") } : e));

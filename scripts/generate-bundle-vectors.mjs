#!/usr/bin/env node
/**
 * Generates the shared test vectors for the bundle format `haextension-bundle/2`
 * into `test-vectors/bundles/` (bundles, `README.md`, `expected.json`).
 *
 * This script deliberately uses only Node built-ins and none of `src/`: it is
 * an independent oracle for `haex sign` / `haex verify` and for every host that
 * verifies bundles. Bad vectors are signed correctly where possible, so that
 * exactly the one rule a vector targets is what rejects it.
 *
 * TEST-ONLY KEYS: both signing keys are derived from public seed strings below.
 * Their private halves are therefore public. They exist only to sign these
 * vectors and must never sign anything else.
 *
 * Usage: node scripts/generate-bundle-vectors.mjs
 */
import { createHash, createPrivateKey, createPublicKey, sign } from "node:crypto";
import { deflateRawSync, crc32 } from "node:zlib";
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "test-vectors", "bundles");
const FORMAT = "haextension-bundle/2";
const MANIFEST = "haextension/manifest.json";
const SIGNATURE = "haextension/signature.json";
const MAX_RATIO = 200;

// ---------------------------------------------------------------------------
// Test-only keys
// ---------------------------------------------------------------------------

const PKCS8_ED25519_PREFIX = Buffer.from("302e020100300506032b657004220420", "hex");
const sha256 = (data) => createHash("sha256").update(data).digest();

function testKey(label) {
  const seedText = `haextension-bundle/2 test vectors only, never use for real signing: ${label}`;
  const der = Buffer.concat([PKCS8_ED25519_PREFIX, sha256(Buffer.from(seedText, "utf8"))]);
  const privateKey = createPrivateKey({ key: der, format: "der", type: "pkcs8" });
  const spki = createPublicKey(privateKey).export({ format: "der", type: "spki" });
  return { label, seedText, privateKey, publicKey: spki.subarray(-32).toString("hex") };
}

const KEY_A = testKey("A");
const KEY_B = testKey("B");

// ---------------------------------------------------------------------------
// Restricted JCS (ASCII keys, safe integers, no floats) — sorted keys, no spaces
// ---------------------------------------------------------------------------

function jcs(value) {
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

const DOS_DATE_1980_01_01 = (0 << 9) | (1 << 5) | 1;
const UNIX_REGULAR_FILE = 0o100644;

/** Deflate when it saves space and keeps the ratio within the limit, otherwise store. */
function chooseMethod(data) {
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
function writeZip(entries, { comment = Buffer.alloc(0), gapBeforeCentral = Buffer.alloc(0) } = {}) {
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

const byPathBytes = (a, b) => Buffer.compare(Buffer.from(a.path, "utf8"), Buffer.from(b.path, "utf8"));
const file = (path, data) => ({ path, data: Buffer.isBuffer(data) ? data : Buffer.from(data, "utf8") });

/**
 * Builds a correctly signed v2 bundle, then lets `tamper` change the archive
 * entries after signing.
 *
 * files:        app files (without the two control files)
 * manifest:     object (written as JCS) or raw Buffer (written verbatim)
 * key:          signing key; its public key goes into signature.json
 * tamper:       (entries) => entries, applied to the zip entries after signing
 */
function buildBundle({ files, manifest, key = KEY_A, tamper = (entries) => entries, zipOptions }) {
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

const replaceEntry = (name, data) => (entries) =>
  entries.map((e) => (e.name === name ? { ...e, data: Buffer.from(data, "utf8") } : e));

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const MINIMAL_HTML = '<!doctype html>\n<html><head><meta charset="utf-8"><title>Minimal</title></head>' +
  "<body><p>minimal</p></body></html>\n";

const minimalManifest = (overrides = {}) => ({
  name: "minimal",
  version: "1.0.0",
  publicKey: KEY_A.publicKey,
  permissions: {},
  ...overrides,
});

const minimalFiles = () => [file("index.html", MINIMAL_HTML)];

/** A tool of the manifest's `tools` block (haex-vault spec 018, contracts/manifest-tools.md). */
const tool = (overrides = {}) => ({
  name: "count_unread",
  title: { de: "Ungelesene zählen", en: "Count unread" },
  description: "Counts unread items.",
  inputSchema: { type: "object", properties: { role: { type: "string", enum: ["inbox", "all"] } } },
  effect: "read",
  examples: { de: ["Wie viele ungelesene habe ich?"], en: ["How many unread do I have?"] },
  ...overrides,
});
const toolsManifest = (tools) => minimalManifest({ tools });

/** The manifest's `openers` block (haex-vault spec 063, contracts/manifest-openers.md). */
const openersManifest = (openers) => minimalManifest({ openers });

/**
 * The manifest's `backend` block (haex-vault spec 110, contracts/manifest-backend.md; vault-sdk spec 002). The
 * format checks the shape and that `component` is a file of the bundle; it does not look inside the file, so
 * the stand-in below is enough.
 */
const backendManifest = (backend) => minimalManifest({ backend });
const BACKEND_BLOCK = { component: "backend/backend.wasm", world: "haex:backend@0.1.0" };
const backendFiles = (...more) => [
  ...minimalFiles(),
  file("backend/backend.wasm", "not a real component: the format does not look inside\n"),
  ...more,
];

/** Same as minimal, plus two scripts used by the tamper vectors. */
const scriptFiles = () => [
  ...minimalFiles(),
  file("assets/a.js", "export const a = 1;\nexport const b = 2;\n"),
  file("assets/b.js", "export const c = 3;\n"),
  file("assets/app.js", "import './a.js';\nimport './b.js';\n"),
];

/** Minimal plus Drizzle migrations in `db/`; `journalTags` null leaves the journal out. */
function withMigrations({ journalTags = ["0000_init", "0001_tags"], sql = {} } = {}) {
  const sqlFiles = { "0000_init": "CREATE TABLE `t` (`id` text PRIMARY KEY NOT NULL);", "0001_tags": "SELECT 1;", ...sql };
  const files = [...minimalFiles()];
  for (const [tag, data] of Object.entries(sqlFiles)) if (data !== null) files.push(file(`db/${tag}.sql`, data));
  if (journalTags) {
    const entries = journalTags.map((tag, idx) => ({ idx, version: "6", when: 1727000000000 + idx, tag, breakpoints: true }));
    files.push(file("db/meta/_journal.json", JSON.stringify({ version: "7", dialect: "sqlite", entries }, null, 2)));
  }
  return buildBundle({ files, manifest: minimalManifest({ migrationsDir: "db" }) });
}

/** The identity point: a valid encoding of a small-order ("weak") Ed25519 public key. */
const WEAK_PUBLIC_KEY = `01${"00".repeat(31)}`;

function notesLike() {
  const table = (t) => `${KEY_A.publicKey}__notes-like__${t}`;
  const journal = {
    version: "7",
    dialect: "sqlite",
    entries: [
      { idx: 0, version: "6", when: 1727000000000, tag: "0000_init", breakpoints: true },
      { idx: 1, version: "6", when: 1727500000000, tag: "0001_tags", breakpoints: true },
    ],
  };
  const html = [
    "<!DOCTYPE html>",
    '<html lang="de"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>Notes</title>",
    '<link rel="stylesheet" href="./_nuxt/entry.B7x2kQ9a.css" crossorigin>',
    '<link rel="modulepreload" as="script" crossorigin href="./_nuxt/Cq3f8Lw1.js">',
    '<script type="module" src="./_nuxt/Cq3f8Lw1.js" crossorigin></script>',
    "</head><body>",
    '<div id="__nuxt"></div><div id="teleports"></div>',
    '<script type="application/json" data-nuxt-data="nuxt-app" data-ssr="false" id="__NUXT_DATA__">' +
      '[{"serverRendered":1},false]</script>',
    '<script>window.__NUXT__={};window.__NUXT__.config={public:{},app:{baseURL:"./",' +
      'buildId:"5c1d0e7a-2f4b-4d8e-9a61-3b7c9e0f1a2d",buildAssetsDir:"/_nuxt/",cdnURL:""}}</script>',
    "</body></html>",
    "",
  ].join("\n");
  const files = [
    file("index.html", html),
    file("200.html", html),
    file("404.html", html),
    file("favicon.ico", Buffer.from("AAABAAEAAQEAAAEAIAAwAAAAFgAAACgAAAABAAAAAgAAAAEAIAAAAAAA", "base64")),
    file("icon.svg", '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16"/></svg>\n'),
    file("_nuxt/Cq3f8Lw1.js", "const e=document.getElementById('__nuxt');e.textContent='notes';\n".repeat(40)),
    file("_nuxt/entry.B7x2kQ9a.css", "body{margin:0;font-family:system-ui,sans-serif}\n"),
    file("_nuxt/builds/latest.json", '{"id":"5c1d0e7a-2f4b-4d8e-9a61-3b7c9e0f1a2d","timestamp":1727500000000}'),
    file("_nuxt/builds/meta/5c1d0e7a-2f4b-4d8e-9a61-3b7c9e0f1a2d.json",
      '{"id":"5c1d0e7a-2f4b-4d8e-9a61-3b7c9e0f1a2d","timestamp":1727500000000,"matcher":{},"prerendered":[]}'),
    // U+FF5E sorts before U+1F600 in UTF-8 bytes but after it in UTF-16 code units.
    file("locales/～.json", '{"wave":"～"}\n'),
    file("locales/\u{1F600}.json", '{"smile":"😀"}\n'),
    file("locales/übersicht.json", '{"title":"Übersicht"}\n'),
    file("database/migrations/0000_init.sql",
      `CREATE TABLE \`${table("notes")}\` (\n\t\`id\` text PRIMARY KEY NOT NULL,\n\t\`title\` text NOT NULL,\n` +
      `\t\`body\` text DEFAULT '' NOT NULL,\n\t\`updated_at\` integer NOT NULL\n);\n--> statement-breakpoint\n` +
      `CREATE INDEX \`${table("notes")}_updated_idx\` ON \`${table("notes")}\` (\`updated_at\`);`),
    file("database/migrations/0001_tags.sql",
      `CREATE TABLE \`${table("tags")}\` (\n\t\`id\` text PRIMARY KEY NOT NULL,\n\t\`note_id\` text NOT NULL,\n` +
      `\t\`tag\` text NOT NULL\n);\n--> statement-breakpoint\n` +
      `CREATE UNIQUE INDEX \`${table("tags")}_note_tag_idx\` ON \`${table("tags")}\` (\`note_id\`, \`tag\`);`),
    file("database/migrations/meta/_journal.json", JSON.stringify(journal, null, 2)),
    file("database/migrations/meta/0000_snapshot.json", '{"version":"6","dialect":"sqlite","tables":{}}\n'),
    file("database/migrations/meta/0001_snapshot.json", '{"version":"6","dialect":"sqlite","tables":{}}\n'),
  ];
  const manifest = {
    name: "notes-like",
    displayName: "Notes",
    version: "1.2.0",
    author: "Test Author",
    entry: "index.html",
    icon: "icon.svg",
    publicKey: KEY_A.publicKey,
    permissions: { database: [], filesystem: [], http: [], shell: [] },
    homepage: null,
    description: "Nuxt-like build with inline scripts and Drizzle migrations",
    singleInstance: false,
    displayMode: "auto",
    migrationsDir: "database/migrations",
    i18n: { en: { name: "Notes", description: "Notes for tests" } },
  };
  return buildBundle({ files, manifest });
}

/** The pre-v2 layout produced by `haexhub sign` (SDK ≤ 3.x). */
function legacyBundle() {
  const sortKeys = (v) =>
    v === null || typeof v !== "object" || Array.isArray(v)
      ? v
      : Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
  const manifest = sortKeys({ ...minimalManifest({ name: "legacy" }), signature: "" });
  const config = '{\n  "dev": {\n    "port": 5173\n  }\n}';
  const content = [
    file("haextension.config.json", config),
    file("haextension/public.key", KEY_A.publicKey),
    file(MANIFEST, JSON.stringify(manifest, null, 2)),
    ...minimalFiles(),
  ].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const hash = sha256(Buffer.concat(content.map((f) => f.data)));
  manifest.signature = sign(null, hash, KEY_A.privateKey).toString("hex");
  const entries = [
    { name: "haextension/", data: Buffer.alloc(0), mode: 0o40755 },
    ...content.map((f) => ({
      name: f.path,
      data: f.path === MANIFEST ? Buffer.from(JSON.stringify(manifest, null, 2), "utf8") : f.data,
    })),
  ];
  return writeZip(entries);
}

// ---------------------------------------------------------------------------
// Vectors
// ---------------------------------------------------------------------------

const MiB = 1024 * 1024;
const L = 2n ** 252n + 27742317777372353535851937790883648493n;

/** Pseudo-random text over a small alphabet: deflates to about a third, far below 200:1. */
function compressible(length) {
  let state = 0x2545f491;
  const out = Buffer.alloc(length);
  for (let i = 0; i < length; i++) {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0;
    out[i] = "abcdefgh".charCodeAt((state >>> 16) % 8);
  }
  return out;
}

/** Changes one entry of the zip entries (by name) after signing. */
const tamperEntry = (name, change) => (entries) => entries.map((e) => (e.name === name ? { ...e, ...change } : e));

/** Info-ZIP Unix extra field (UID/GID 1000), as common zip tools write it. */
const UNIX_EXTRA = Buffer.from("75780b000104e803000004e8030000", "hex");
const zeros = (n) => Buffer.alloc(n);
const many = Array.from({ length: 1998 }, (_, i) => file(`f/${String(i).padStart(4, "0")}.txt`, `${i}\n`));

const VECTORS = [
  ["good-minimal", null, "index.html and manifest only", () =>
    buildBundle({ files: minimalFiles(), manifest: minimalManifest() })],
  ["good-notes-like", null, "Nuxt-like build: inline scripts, nested and non-ASCII paths, Drizzle migrations", notesLike],

  ["good-large-deflated", null, "assets/big.js: 300 KiB deflated, so it inflates in several steps", () =>
    buildBundle({ files: [...minimalFiles(), file("assets/big.js", compressible(300 * 1024))],
      manifest: minimalManifest() })],
  ["good-semver-prerelease", null, "version 2.0.0-rc.1+build.007 (leading zero allowed in build metadata)", () =>
    buildBundle({ files: minimalFiles(), manifest: minimalManifest({ version: "2.0.0-rc.1+build.007" }) })],
  ["good-migrations-no-journal", null, "migrationsDir db with two .sql files and no meta/_journal.json", () =>
    withMigrations({ journalTags: null })],

  ["bad-moved-content", { kind: "file_mismatch", path: "assets/a.js" },
    "a line moved from assets/a.js to assets/b.js; concatenated content unchanged", () =>
      buildBundle({ files: scriptFiles(), manifest: minimalManifest(),
        tamper: (e) => replaceEntry("assets/b.js", "export const b = 2;\nexport const c = 3;\n")(
          replaceEntry("assets/a.js", "export const a = 1;\n")(e)) })],
  ["bad-renamed-file", { kind: "file_mismatch", path: "assets/app.js" },
    "assets/app.js renamed to assets/app2.js", () =>
      buildBundle({ files: scriptFiles(), manifest: minimalManifest(),
        tamper: (e) => e.map((x) => (x.name === "assets/app.js" ? { ...x, name: "assets/app2.js" } : x)) })],
  ["bad-extra-file", { kind: "file_mismatch", path: "assets/evil.js" },
    "unlisted assets/evil.js added", () =>
      buildBundle({ files: scriptFiles(), manifest: minimalManifest(),
        tamper: (e) => [...e, { name: "assets/evil.js", data: Buffer.from("alert(1);\n") }] })],
  ["bad-missing-file", { kind: "file_mismatch", path: "assets/b.js" },
    "listed assets/b.js removed", () =>
      buildBundle({ files: scriptFiles(), manifest: minimalManifest(),
        tamper: (e) => e.filter((x) => x.name !== "assets/b.js") })],
  ["bad-empty-file-added", { kind: "file_mismatch", path: "assets/empty.js" },
    "unlisted empty assets/empty.js added", () =>
      buildBundle({ files: scriptFiles(), manifest: minimalManifest(),
        tamper: (e) => [...e, { name: "assets/empty.js", data: Buffer.alloc(0) }] })],
  ["bad-duplicate-entry", { kind: "entry_duplicate" },
    "index.html appears twice in the central directory", () =>
      buildBundle({ files: minimalFiles(), manifest: minimalManifest(),
        tamper: (e) => [...e, { name: "index.html", data: Buffer.from("<script>alert(1)</script>") }] })],
  ["bad-case-collision", { kind: "entry_duplicate" },
    "index.html and Index.html (equal after NFC and lowercasing), both listed", () =>
      buildBundle({ files: [...minimalFiles(), file("Index.html", "<p>other</p>")], manifest: minimalManifest() })],
  ["bad-dotdot", { kind: "entry_path_invalid" }, "listed path assets/../../evil.js", () =>
    buildBundle({ files: [...minimalFiles(), file("assets/../../evil.js", "x")], manifest: minimalManifest() })],
  ["bad-absolute", { kind: "entry_path_invalid" }, "listed path /etc/evil.js", () =>
    buildBundle({ files: [...minimalFiles(), file("/etc/evil.js", "x")], manifest: minimalManifest() })],
  ["bad-backslash", { kind: "entry_path_invalid" }, "listed path assets\\evil.js", () =>
    buildBundle({ files: [...minimalFiles(), file("assets\\evil.js", "x")], manifest: minimalManifest() })],
  ["bad-symlink", { kind: "entry_kind" }, "listed entry docs/link with Unix symlink mode", () =>
    buildBundle({ files: [...minimalFiles(), file("docs/link", "../index.html")], manifest: minimalManifest(),
      tamper: (e) => e.map((x) => (x.name === "docs/link" ? { ...x, mode: 0o120777 } : x)) })],
  ["bad-not-nfc", { kind: "entry_path_invalid" }, "listed path cafe\\u0301.txt (NFD, not NFC)", () =>
    buildBundle({ files: [...minimalFiles(), file("café.txt", "x")], manifest: minimalManifest() })],
  ["bad-manifest-not-canonical", { kind: "manifest_not_canonical" },
    "manifest pretty-printed (listed and signed with these bytes)", () =>
      buildBundle({ files: minimalFiles(),
        manifest: Buffer.from(JSON.stringify(JSON.parse(jcs(minimalManifest())), null, 2), "utf8") })],
  ["bad-manifest-float", { kind: "manifest_not_canonical" },
    "manifest contains the number 1.5 (listed and signed with these bytes)", () =>
      buildBundle({ files: minimalFiles(),
        manifest: Buffer.from(jcs(minimalManifest({ priority: 7 })).replace('"priority":7', '"priority":1.5')) })],
  ["bad-manifest-invalid", { kind: "manifest_invalid" }, "manifest name Notes_App violates FR-004", () =>
    buildBundle({ files: minimalFiles(), manifest: minimalManifest({ name: "Notes_App" }) })],
  ["bad-version-leading-zero", { kind: "manifest_invalid" }, "version 1.0.0-rc.01 (leading zero in a numeric pre-release identifier)", () =>
    buildBundle({ files: minimalFiles(), manifest: minimalManifest({ version: "1.0.0-rc.01" }) })],
  ["bad-entry-missing", { kind: "manifest_invalid" }, "entry app.html is not a file of the bundle", () =>
    buildBundle({ files: minimalFiles(), manifest: minimalManifest({ entry: "app.html" }) })],
  ["bad-migrations-dir", { kind: "manifest_invalid" }, "migrationsDir ../migrations breaks the path rules", () =>
    buildBundle({ files: minimalFiles(), manifest: minimalManifest({ migrationsDir: "../migrations" }) })],
  ["bad-permissions-array", { kind: "manifest_invalid" }, "permissions is an array, not an object", () =>
    buildBundle({ files: minimalFiles(), manifest: minimalManifest({ permissions: ["http.fetch"] }) })],
  ["good-tools", null, "tools block with a read and a change tool", () =>
    buildBundle({ files: minimalFiles(),
      manifest: toolsManifest([tool(), tool({ name: "add_entry", effect: "change" })]) })],
  ["bad-tools-not-array", { kind: "manifest_invalid" }, "tools is an object, not an array", () =>
    buildBundle({ files: minimalFiles(), manifest: toolsManifest({ count_unread: tool() }) })],
  ["bad-tools-name", { kind: "manifest_invalid" }, "tool name Count-Unread breaks ^[a-z][a-z0-9_]{0,31}$", () =>
    buildBundle({ files: minimalFiles(), manifest: toolsManifest([tool({ name: "Count-Unread" })]) })],
  ["bad-tools-duplicate", { kind: "manifest_invalid" }, "two tools named count_unread", () =>
    buildBundle({ files: minimalFiles(), manifest: toolsManifest([tool(), tool()]) })],
  ["bad-tools-effect", { kind: "manifest_invalid" }, "tool effect write is not read, change or destructive", () =>
    buildBundle({ files: minimalFiles(), manifest: toolsManifest([tool({ effect: "write" })]) })],
  ["bad-tools-title", { kind: "manifest_invalid" }, "tool title without en", () =>
    buildBundle({ files: minimalFiles(), manifest: toolsManifest([tool({ title: { de: "Zählen" } })]) })],
  ["bad-tools-examples", { kind: "manifest_invalid" }, "tool examples.de is empty", () =>
    buildBundle({ files: minimalFiles(),
      manifest: toolsManifest([tool({ examples: { de: [], en: ["How many?"] } })]) })],
  ["bad-tools-schema", { kind: "manifest_invalid" }, "tool inputSchema has type string, not object", () =>
    buildBundle({ files: minimalFiles(), manifest: toolsManifest([tool({ inputSchema: { type: "string" } })]) })],
  ["bad-tools-unknown-key", { kind: "manifest_invalid" }, "tool has the unknown key risk", () =>
    buildBundle({ files: minimalFiles(), manifest: toolsManifest([tool({ risk: "low" })]) })],
  ["bad-tools-too-many", { kind: "manifest_invalid" }, "33 tools, more than 32", () =>
    buildBundle({ files: minimalFiles(),
      manifest: toolsManifest(Array.from({ length: 33 }, (_, i) => tool({ name: `tool_${i}` }))) })],
  ["good-openers", null, "openers block with the known kind mail.compose and a kind of the right form no host knows", () =>
    buildBundle({ files: minimalFiles(), manifest: openersManifest(["mail.compose", "tel.dial"]) })],
  ["bad-openers-not-array", { kind: "manifest_invalid" }, "openers is an object, not an array of strings", () =>
    buildBundle({ files: minimalFiles(), manifest: openersManifest({ "mail.compose": true }) })],
  ["bad-openers-not-strings", { kind: "manifest_invalid" }, "openers holds a number", () =>
    buildBundle({ files: minimalFiles(), manifest: openersManifest(["mail.compose", 1]) })],
  ["bad-openers-too-many", { kind: "manifest_invalid" }, "9 openers, more than 8", () =>
    buildBundle({ files: minimalFiles(),
      manifest: openersManifest(Array.from({ length: 9 }, (_, i) => `kind.k${i}`)) })],
  ["bad-openers-form", { kind: "manifest_invalid" }, "opener Mail.compose breaks ^[a-z][a-z0-9]*(\\.[a-z][a-z0-9]*)+$", () =>
    buildBundle({ files: minimalFiles(), manifest: openersManifest(["Mail.compose"]) })],
  ["bad-openers-too-long", { kind: "manifest_invalid" }, "opener kind of 33 characters", () =>
    buildBundle({ files: minimalFiles(), manifest: openersManifest([`a.${"b".repeat(31)}`]) })],
  ["bad-openers-duplicate", { kind: "manifest_invalid" }, "mail.compose twice", () =>
    buildBundle({ files: minimalFiles(), manifest: openersManifest(["mail.compose", "mail.compose"]) })],
  ["good-backend", null, "backend block with a component in the bundle, an interface version and a resource request", () =>
    buildBundle({ files: backendFiles(), manifest: backendManifest({ ...BACKEND_BLOCK,
      resources: { wallClockMs: 5000, memoryMiB: 128, fuel: 2000000000 } }) })],
  ["good-backend-null", null, "backend is null, read as no block", () =>
    buildBundle({ files: minimalFiles(), manifest: backendManifest(null) })],
  ["bad-backend-not-object", { kind: "manifest_invalid" }, "backend is an array, not an object", () =>
    buildBundle({ files: backendFiles(), manifest: backendManifest([]) })],
  ["bad-backend-unknown-key", { kind: "manifest_invalid" }, "backend has a key the block does not know", () =>
    buildBundle({ files: backendFiles(), manifest: backendManifest({ ...BACKEND_BLOCK, extra: 1 }) })],
  ["bad-backend-component-missing", { kind: "manifest_invalid" }, "backend has no component", () =>
    buildBundle({ files: backendFiles(), manifest: backendManifest({ world: BACKEND_BLOCK.world }) })],
  ["bad-backend-component-path", { kind: "manifest_invalid" }, "backend component ../backend.wasm breaks the bundle path rule", () =>
    buildBundle({ files: backendFiles(), manifest: backendManifest({ ...BACKEND_BLOCK, component: "../backend.wasm" }) })],
  ["bad-backend-component-extension", { kind: "manifest_invalid" }, "backend component is a file of the bundle but does not end in .wasm", () =>
    buildBundle({ files: backendFiles(file("backend/readme.txt", "x\n")),
      manifest: backendManifest({ ...BACKEND_BLOCK, component: "backend/readme.txt" }) })],
  ["bad-backend-component-not-in-bundle", { kind: "manifest_invalid" }, "backend component backend/missing.wasm is not a file of the bundle", () =>
    buildBundle({ files: backendFiles(), manifest: backendManifest({ ...BACKEND_BLOCK, component: "backend/missing.wasm" }) })],
  ["bad-backend-world-missing", { kind: "manifest_invalid" }, "backend has no interface version", () =>
    buildBundle({ files: backendFiles(), manifest: backendManifest({ component: BACKEND_BLOCK.component }) })],
  ["bad-backend-world-form", { kind: "manifest_invalid" }, "backend world backend@0.1.0 is not of the form haex:<name>@<major>.<minor>.<patch>", () =>
    buildBundle({ files: backendFiles(), manifest: backendManifest({ ...BACKEND_BLOCK, world: "backend@0.1.0" }) })],
  ["bad-backend-resources-unknown-key", { kind: "manifest_invalid" }, "backend resources has a key the block does not know", () =>
    buildBundle({ files: backendFiles(), manifest: backendManifest({ ...BACKEND_BLOCK, resources: { cpuMs: 5 } }) })],
  ["bad-backend-resource-zero", { kind: "manifest_invalid" }, "backend resource fuel is 0, not a positive integer", () =>
    buildBundle({ files: backendFiles(), manifest: backendManifest({ ...BACKEND_BLOCK, resources: { fuel: 0 } }) })],
  ["bad-backend-resource-string", { kind: "manifest_invalid" }, "backend resource memoryMiB is a string, not a positive integer", () =>
    buildBundle({ files: backendFiles(), manifest: backendManifest({ ...BACKEND_BLOCK, resources: { memoryMiB: "big" } }) })],
  ["bad-weak-key", { kind: "manifest_invalid" },
    "manifest and signature.json both name the small-order identity point as publicKey", () =>
      buildBundle({ files: minimalFiles(), manifest: minimalManifest({ publicKey: WEAK_PUBLIC_KEY }),
        key: { publicKey: WEAK_PUBLIC_KEY, privateKey: KEY_A.privateKey } })],
  ["bad-journal-missing-sql", { kind: "manifest_invalid" }, "db/meta/_journal.json names 0001_tags, db/0001_tags.sql is absent", () =>
    withMigrations({ sql: { "0001_tags": null } })],
  ["bad-migration-not-utf8", { kind: "manifest_invalid" }, "db/0001_tags.sql named by the journal is not UTF-8", () =>
    withMigrations({ sql: { "0001_tags": Buffer.from([0x53, 0x45, 0xff, 0x3b]) } })],
  ["bad-key-mismatch", { kind: "public_key_mismatch" },
    "manifest.publicKey is test key B, signature.json is key A (validly signed by A)", () =>
      buildBundle({ files: minimalFiles(), manifest: minimalManifest({ publicKey: KEY_B.publicKey }) })],
  ["bad-signature-unreduced-s", { kind: "signature_invalid" },
    "S of the signature replaced by S + L (verifies under a check that does not require S < L)", () =>
      buildBundle({ files: minimalFiles(), manifest: minimalManifest(),
        tamper: (e) => e.map((x) => {
          if (x.name !== SIGNATURE) return x;
          const text = x.data.toString("utf8");
          const changed = text.replace(/"signature":"([0-9a-f]{128})"/, (_, hex) => {
            const bytes = Buffer.from(hex, "hex");
            const s = BigInt(`0x${Buffer.from(bytes.subarray(32)).reverse().toString("hex")}`) + L;
            const sBytes = Buffer.from(s.toString(16).padStart(64, "0"), "hex").reverse();
            return `"signature":"${Buffer.concat([bytes.subarray(0, 32), sBytes]).toString("hex")}"`;
          });
          return { ...x, data: Buffer.from(changed, "utf8") };
        }) })],
  ["bad-signature", { kind: "signature_invalid" }, "last byte of the signature flipped", () =>
    buildBundle({ files: minimalFiles(), manifest: minimalManifest(),
      tamper: (e) => e.map((x) => {
        if (x.name !== SIGNATURE) return x;
        const text = x.data.toString("utf8");
        const flipped = text.replace(/"signature":"([0-9a-f]+)"/, (_, hex) =>
          `"signature":"${hex.slice(0, -1)}${hex.endsWith("0") ? "1" : "0"}"`);
        return { ...x, data: Buffer.from(flipped, "utf8") };
      }) })],
  ["bad-zip-bomb", { kind: "entry_too_large" }, "listed bomb.bin: 26 MiB of zeros (> 25 MiB), deflated", () =>
    buildBundle({ files: [...minimalFiles(), file("bomb.bin", zeros(26 * MiB))], manifest: minimalManifest(),
      tamper: (e) => e.map((x) => (x.name === "bomb.bin" ? { ...x, method: 8 } : x)) })],
  ["bad-entry-overflow", { kind: "entry_too_large" },
    "index.html declares 16 bytes uncompressed but inflates to more", () =>
      buildBundle({ files: minimalFiles(), manifest: minimalManifest(),
        tamper: (e) => e.map((x) => (x.name === "index.html" ? { ...x, method: 8, declaredSize: 16 } : x)) })],
  ["bad-ratio", { kind: "entry_ratio" }, "listed zeros.bin: 1 MiB of zeros deflated (ratio > 200:1)", () =>
    buildBundle({ files: [...minimalFiles(), file("zeros.bin", zeros(MiB))], manifest: minimalManifest(),
      tamper: (e) => e.map((x) => (x.name === "zeros.bin" ? { ...x, method: 8 } : x)) })],
  ["bad-too-many-entries", { kind: "archive_too_large" }, "2001 entries, all listed (limit 2000)", () =>
    buildBundle({ files: [...minimalFiles(), ...many], manifest: minimalManifest() })],
  ["bad-truncated", { kind: "archive_invalid" }, "good-minimal without its end-of-central-directory record", () =>
    buildBundle({ files: minimalFiles(), manifest: minimalManifest() }).subarray(0, -22)],
  ["bad-local-header", { kind: "archive_invalid" },
    "index.html stored, but its local header claims Deflate (central directory says Stored)", () =>
      buildBundle({ files: minimalFiles(), manifest: minimalManifest(),
        tamper: (e) => e.map((x) => (x.name === "index.html" ? { ...x, method: 0, localMethod: 8 } : x)) })],
  ["bad-archive-comment", { kind: "archive_invalid" }, "good-minimal with an archive comment after the end record", () =>
    buildBundle({ files: minimalFiles(), manifest: minimalManifest(), zipOptions: { comment: Buffer.from("comment") } })],
  ["bad-entry-gap", { kind: "archive_invalid", path: "index.html" },
    "16 unreferenced bytes between haextension/signature.json and index.html", () =>
      buildBundle({ files: minimalFiles(), manifest: minimalManifest(),
        tamper: tamperEntry("index.html", { gapBefore: Buffer.alloc(16, 0x41) }) })],
  ["bad-gap-before-central-directory", { kind: "archive_invalid" },
    "16 unreferenced bytes between the last entry and the central directory", () =>
      buildBundle({ files: minimalFiles(), manifest: minimalManifest(),
        zipOptions: { gapBeforeCentral: Buffer.alloc(16, 0x41) } })],
  ["bad-data-descriptor", { kind: "archive_invalid", path: "index.html" },
    "index.html with a data descriptor (sizes and CRC-32 after the data)", () =>
      buildBundle({ files: minimalFiles(), manifest: minimalManifest(),
        tamper: tamperEntry("index.html", { dataDescriptor: true }) })],
  ["bad-central-extra-field", { kind: "archive_invalid", path: "index.html" },
    "index.html with an Info-ZIP Unix extra field in its central-directory record", () =>
      buildBundle({ files: minimalFiles(), manifest: minimalManifest(),
        tamper: tamperEntry("index.html", { centralExtra: UNIX_EXTRA }) })],
  ["bad-local-extra-field", { kind: "archive_invalid", path: "index.html" },
    "index.html with an Info-ZIP Unix extra field in its local header", () =>
      buildBundle({ files: minimalFiles(), manifest: minimalManifest(),
        tamper: tamperEntry("index.html", { localExtra: UNIX_EXTRA }) })],
  ["bad-utf8-flag-missing", { kind: "archive_invalid", path: "locales/übersicht.json" },
    "listed locales/übersicht.json without the UTF-8 flag", () =>
      buildBundle({ files: [...minimalFiles(), file("locales/übersicht.json", '{"title":"Übersicht"}\n')],
        manifest: minimalManifest(), tamper: tamperEntry("locales/übersicht.json", { utf8Flag: false }) })],
  ["bad-deflate-trailing-data", { kind: "archive_invalid", path: "index.html" },
    "index.html deflated, with unsigned bytes after the end of its deflate stream", () =>
      buildBundle({ files: minimalFiles(), manifest: minimalManifest(),
        tamper: tamperEntry("index.html", { method: 8, payloadSuffix: Buffer.from("HIDDEN-PAYLOAD") }) })],
  ["bad-forbidden-private-key", { kind: "entry_path_invalid" },
    "listed haextension/private.key (placeholder content, no key)", () =>
      buildBundle({ files: [...minimalFiles(), file("haextension/private.key", "placeholder, not a key\n")],
        manifest: minimalManifest() })],
  ["legacy-format", { kind: "legacy_signature_format" },
    "pre-v2 layout: signature in manifest, no signature.json, config, public.key and a directory entry", legacyBundle],
];

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------

mkdirSync(OUT_DIR, { recursive: true });
for (const name of readdirSync(OUT_DIR)) {
  if (name.endsWith(".xt")) rmSync(join(OUT_DIR, name));
}

const expected = {};
const lines = [];
for (const [name, error, description, build] of VECTORS) {
  writeFileSync(join(OUT_DIR, `${name}.xt`), build());
  expected[`${name}.xt`] = error ? { valid: false, ...error } : { valid: true };
  const outcome = !error ? "valid" : error.path ? `\`${error.kind} { path: "${error.path}" }\`` : `\`${error.kind}\``;
  lines.push(`- \`${name}.xt\` — ${outcome} — ${description}`);
}
writeFileSync(join(OUT_DIR, "expected.json"), `${JSON.stringify(expected, null, 2)}\n`);

const readme = `# Test vectors: \`${FORMAT}\`

Generated by \`scripts/generate-bundle-vectors.mjs\` (\`pnpm vectors:bundles\`); do not edit by hand.
Format: \`contracts/bundle-format.md\` of haex-vault spec 017. \`expected.json\` holds the same outcomes for tests.

**Test-only keys.** Every vector is signed with test key A (key B appears only in \`bad-key-mismatch\`;
\`bad-weak-key\` names the small-order identity point as its public key).
Both keys are derived from public seeds in the script, so their private halves are public:
never trust them and never sign anything else with them.

- Key A public key: \`${KEY_A.publicKey}\`
- Key B public key: \`${KEY_B.publicKey}\`
- Derivation: Ed25519 seed = SHA-256(UTF-8 seed text), seed text in \`testKey()\` of the script.

## Check order

The expected kind assumes this order; the first failing check wins.

1. Archive: file ≤ 64 MiB (\`archive_too_large\`); end record in the last 22 bytes (no archive comment),
   central directory readable, no ZIP64, counts consistent (\`archive_invalid\`); ≤ 2000 entries
   (\`archive_too_large\`).
2. Legacy: no \`haextension/signature.json\` and \`haextension/manifest.json\` is JSON with a \`signature\`
   field → \`legacy_signature_format\`.
3. Per entry, in central-directory order: name is UTF-8 (\`entry_path_invalid\`); regular file only,
   no directory/symlink/encryption, method Stored or Deflate (\`entry_kind\`); path rules and forbidden
   files (\`entry_path_invalid\`); exact or NFC+lowercase duplicate (\`entry_duplicate\`); declared size
   ≤ 25 MiB (\`entry_too_large\`); declared total ≤ 64 MiB (\`archive_too_large\`); ratio ≤ 200:1
   (\`entry_ratio\`); layout (\`archive_invalid\`): the entry starts right after the previous one (the first
   at offset 0), no data descriptor, no extra fields, a non-ASCII name carries the UTF-8 flag; data yields
   more bytes than declared (\`entry_too_large\`), fewer bytes, bad CRC, bytes after the end of the deflate
   stream or inconsistent local header (\`archive_invalid\`). After the last entry: the central directory
   starts right after it (\`archive_invalid\`). The layout rules make every zip reader see the same entries.
4. Control files: manifest present (\`manifest_invalid\`), canonical restricted JSON
   (\`manifest_not_canonical\`); \`signature.json\` present, canonical, well-formed (\`signature_invalid\`).
5. Files: entries (without \`signature.json\`) equal \`files\` by path, size and SHA-256; the first differing
   path in UTF-8 byte order is reported (\`file_mismatch { path }\`).
6. \`manifest.publicKey == signature.publicKey\` (\`public_key_mismatch\`); manifest valid (\`manifest_invalid\`):
   \`name\` per FR-004; \`version\` SemVer 2.0.0 as the Rust \`semver\` crate parses it (no leading zeros except
   in build metadata, no empty identifiers, major/minor/patch ≤ u64); valid Ed25519 public key of large order;
   \`entry\` (default \`index.html\`) listed; \`migrationsDir\` a valid bundle path; \`permissions\` an object.
   Migrations: with \`<migrationsDir>/meta/_journal.json\` it is restricted JSON (canonical form not required)
   with an \`entries\` array, each entry with a unique non-negative integer \`idx\` and a unique string \`tag\`
   whose \`<migrationsDir>/<tag>.sql\` is listed; without a journal the migrations are the \`*.sql\` files
   directly in \`migrationsDir\`; every migration file is UTF-8 (\`manifest_invalid\`).
7. Ed25519 signature over \`"${FORMAT}\\n"\` + JCS(\`signature.json\` without \`signature\`), strict
   (\`signature_invalid\`).

## Vectors

${lines.join("\n")}
`;
writeFileSync(join(OUT_DIR, "README.md"), readme);
console.log(`wrote ${VECTORS.length} vectors to ${OUT_DIR}`);

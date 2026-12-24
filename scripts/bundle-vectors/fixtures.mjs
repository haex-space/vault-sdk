/** The bundles and manifests the vectors start from. */
import { sign } from "node:crypto";
import {
  MANIFEST,
  sha256,
  KEY_A,
  writeZip,
  file,
  buildBundle,
} from "./format.mjs";

export const MINIMAL_HTML = '<!doctype html>\n<html><head><meta charset="utf-8"><title>Minimal</title></head>' +
  "<body><p>minimal</p></body></html>\n";

export const minimalManifest = (overrides = {}) => ({
  name: "minimal",
  version: "1.0.0",
  publicKey: KEY_A.publicKey,
  permissions: {},
  ...overrides,
});

export const minimalFiles = () => [file("index.html", MINIMAL_HTML)];

/** A tool of the manifest's `tools` block (haex-vault spec 018, contracts/manifest-tools.md). */
export const tool = (overrides = {}) => ({
  name: "count_unread",
  title: { de: "Ungelesene zählen", en: "Count unread" },
  description: "Counts unread items.",
  inputSchema: { type: "object", properties: { role: { type: "string", enum: ["inbox", "all"] } } },
  effect: "read",
  examples: { de: ["Wie viele ungelesene habe ich?"], en: ["How many unread do I have?"] },
  ...overrides,
});
export const toolsManifest = (tools) => minimalManifest({ tools });

/** The manifest's `openers` block (haex-vault spec 063, contracts/manifest-openers.md). */
export const openersManifest = (openers) => minimalManifest({ openers });

/**
 * The manifest's `backend` block (haex-vault spec 110, contracts/manifest-backend.md; vault-sdk spec 002). The
 * format checks the shape and that `component` is a file of the bundle; it does not look inside the file, so
 * the stand-in below is enough.
 */
export const backendManifest = (backend) => minimalManifest({ backend });
export const BACKEND_BLOCK = { component: "backend/backend.wasm", world: "haex:backend@0.1.0" };
export const backendFiles = (...more) => [
  ...minimalFiles(),
  file("backend/backend.wasm", "not a real component: the format does not look inside\n"),
  ...more,
];

/** Same as minimal, plus two scripts used by the tamper vectors. */
export const scriptFiles = () => [
  ...minimalFiles(),
  file("assets/a.js", "export const a = 1;\nexport const b = 2;\n"),
  file("assets/b.js", "export const c = 3;\n"),
  file("assets/app.js", "import './a.js';\nimport './b.js';\n"),
];

/** Minimal plus Drizzle migrations in `db/`; `journalTags` null leaves the journal out. */
export function withMigrations({ journalTags = ["0000_init", "0001_tags"], sql = {} } = {}) {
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
export const WEAK_PUBLIC_KEY = `01${"00".repeat(31)}`;

export function notesLike() {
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
export function legacyBundle() {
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

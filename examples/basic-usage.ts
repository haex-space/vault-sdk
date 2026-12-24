/**
 * A notes extension: application context, database, sync and search.
 *
 * Reload and search handlers are registered before `ready()` resolves, so no event is missed.
 */

import { createHaexVaultSdk, HAEXTENSION_EVENTS } from "@haex-space/vault-sdk";
import type { ContextChangedEvent, SearchRequestEvent, SyncTablesUpdatedEvent } from "@haex-space/vault-sdk";
import manifest from "./haextension/manifest.json";

const client = createHaexVaultSdk({ manifest });

// ==========================================
// 1. Application context
// ==========================================

function applyContext({ theme, locale }: { theme: string; locale: string }) {
  const systemIsDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = theme === "dark" || (theme === "system" && systemIsDark);
  document.documentElement.dataset.theme = isDark ? "dark" : "light";
  document.documentElement.lang = locale;
}

client.on(HAEXTENSION_EVENTS.CONTEXT_CHANGED, (event) => {
  applyContext((event as ContextChangedEvent).data.context);
});

// ==========================================
// 2. Database: a row is an array of values, in the order of the selected columns
// ==========================================

type NoteRow = [id: number, title: string, content: string];

async function listNotes(): Promise<NoteRow[]> {
  return client.database.query<NoteRow>(`SELECT id, title, content FROM "${client.getTableName("notes")}"`);
}

export async function createNote(title: string, content: string): Promise<number> {
  return client.database.insert(client.getTableName("notes"), { title, content });
}

// ==========================================
// 3. Sync: other devices changed tables this extension may read
// ==========================================

client.on(HAEXTENSION_EVENTS.SYNC_TABLES_UPDATED, async (event) => {
  const { tables } = (event as SyncTablesUpdatedEvent).data;
  if (tables.includes(client.getTableName("notes"))) console.log("Notes:", await listNotes());
});

// ==========================================
// 4. Search: answer the search bar of the host
// ==========================================

client.on(HAEXTENSION_EVENTS.SEARCH_REQUEST, async (event) => {
  const { query, requestId } = (event as SearchRequestEvent).data;
  const pattern = `%${query.query}%`;
  const rows = await client.database.query<NoteRow>(
    `SELECT id, title, content FROM "${client.getTableName("notes")}" WHERE title LIKE ? OR content LIKE ? LIMIT ?`,
    [pattern, pattern, query.limit ?? 10],
  );
  await client.respondToSearch(
    requestId,
    rows.map(([id, title, content]) => ({
      id: `note-${id}`,
      title,
      description: content.slice(0, 100),
      type: "note",
      data: { noteId: id },
    })),
  );
});

// ==========================================
// 5. Start
// ==========================================

await client.ready();
if (client.context) applyContext(client.context);
await client.database.createTable(
  client.getTableName("notes"),
  "id INTEGER PRIMARY KEY, title TEXT NOT NULL, content TEXT NOT NULL",
);
console.log("Notes:", await listNotes());

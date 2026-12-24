import { describe, expect, it } from "vitest";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { eq } from "drizzle-orm";
import { createDrizzleInstance } from "../database";
import { DatabaseAPI } from "../../api/database";
import type { HaexVaultSdk } from "../../client";

const notes = sqliteTable("notes", { id: integer("id").primaryKey(), title: text("title") });
const extensionInfo = { publicKey: "k", name: "n", version: "1.0.0" };

/** A host that answers every statement with `rows`, as arrays of values. */
function host(rows: unknown[][]) {
  const calls: Array<{ method: string; params: Record<string, unknown> }> = [];
  const request = async (method: string, params: Record<string, unknown> = {}) => {
    calls.push({ method, params });
    return { rows, columns: [], rowsAffected: 0 };
  };
  return { calls, request: request as <T>(method: string, params?: Record<string, unknown>) => Promise<T> };
}

describe("Drizzle over the host", () => {
  const db = (rows: unknown[][]) =>
    createDrizzleInstance({ notes }, extensionInfo, host(rows).request, () => undefined);

  it("get() and findFirst() read the columns of the row", async () => {
    const row = { id: 7, title: "hello" };
    await expect(db([[7, "hello"]]).select().from(notes).where(eq(notes.id, 7)).get()).resolves.toEqual(row);
    await expect(db([[7, "hello"]]).query.notes.findFirst()).resolves.toEqual(row);
  });

  it("get() and findFirst() are undefined without a row", async () => {
    await expect(db([]).select().from(notes).get()).resolves.toBeUndefined();
    await expect(db([]).query.notes.findFirst()).resolves.toBeUndefined();
  });
});

describe("DatabaseAPI", () => {
  it("count() reads the value from the row array", async () => {
    const { request } = host([[42]]);
    await expect(new DatabaseAPI({ request } as unknown as HaexVaultSdk).count("notes")).resolves.toBe(42);
  });

  it("sends the statement as `sql`, the name every host reads", async () => {
    const { request, calls } = host([]);
    const api = new DatabaseAPI({ request } as unknown as HaexVaultSdk);
    await api.query("SELECT 1");
    await api.execute("DELETE FROM notes", [1]);
    expect(calls.map((call) => call.params)).toEqual([
      { sql: "SELECT 1", params: [] },
      { sql: "DELETE FROM notes", params: [1] },
    ]);
  });
});

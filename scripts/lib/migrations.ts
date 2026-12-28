import { readFileSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import {
  assertConnectedToDisposable,
  assertDemo,
  assertDisposable,
  DEMO_DATABASE,
} from "./guard";

const FOLDER = join(import.meta.dirname, "../../drizzle");

type JournalEntry = { tag: string; when: number };

export const readJournal = () =>
  (
    JSON.parse(readFileSync(join(FOLDER, "meta/_journal.json"), "utf8")) as {
      entries: JournalEntry[];
    }
  ).entries;

export const readRollback = (tag: string) =>
  readFileSync(join(FOLDER, "down", `${tag}.sql`), "utf8");

async function connected<T>(url: string, work: (client: Client) => Promise<T>) {
  const client = new Client({
    connectionString: url,
    connectionTimeoutMillis: 5_000,
  });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

export const migrateUp = (ownerUrl: string) =>
  connected(ownerUrl, (client) =>
    migrate(drizzle(client), { migrationsFolder: FOLDER }),
  );

/** Undoes the newest applied migration. Returns its name, or null when there is none. Local databases only. */
export async function rollbackLast(ownerUrl: string): Promise<string | null> {
  assertDisposable(ownerUrl);
  return connected(ownerUrl, async (client) => {
    await assertConnectedToDisposable(client);
    await client.query("begin");
    try {
      const { rows } = await client.query<{ id: number; created_at: string }>(
        "select id, created_at from drizzle.__drizzle_migrations order by created_at desc limit 1",
      );
      const last = rows[0];
      if (!last) {
        await client.query("rollback");
        return null;
      }
      const entry = readJournal().find(
        (e) => e.when === Number(last.created_at),
      );
      if (!entry)
        throw new Error("The newest applied migration is not in this code.");
      await client.query(readRollback(entry.tag));
      await client.query(
        "delete from drizzle.__drizzle_migrations where id = $1",
        [last.id],
      );
      await client.query("commit");
      return entry.tag;
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  });
}

/** Removes everything in a local database and builds it again from the migrations. */
export async function resetDatabase(ownerUrl: string) {
  assertDisposable(ownerUrl);
  await rebuild(ownerUrl);
}
/** The same for the demo database, and for no other. */
export async function resetDemoDatabase(ownerUrl: string) {
  assertDemo(ownerUrl);
  await rebuild(ownerUrl, [DEMO_DATABASE]);
}

async function rebuild(ownerUrl: string, allowed?: string[]) {
  await connected(ownerUrl, async (client) => {
    await assertConnectedToDisposable(client, allowed);
    await client.query(
      "drop schema if exists drizzle cascade; drop schema public cascade; create schema public",
    );
  });
  await migrateUp(ownerUrl);
}

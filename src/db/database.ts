import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { z } from "zod";
import { logError } from "@/lib/log";
import * as schema from "./schema";

const connect = (pool: Pool) => drizzle(pool, { schema });
type Transaction = Parameters<
  Parameters<ReturnType<typeof connect>["transaction"]>[0]
>[0];

/**
 * Next.js prints an uncaught error's message. PostgreSQL and Drizzle quote the values in theirs, which can be a name
 * or an email, so only the code and the constraint are kept. Drizzle's error is known by its fields, not its class:
 * a build can hold two copies of Drizzle, and then `instanceof` misses it.
 */
export function withoutValues(error: unknown): unknown {
  if (!(error instanceof Error && "query" in error && "params" in error))
    return error;
  const { code, table, constraint } = (error.cause ?? {}) as Record<
    string,
    string | undefined
  >;
  const safe = new Error("Database query failed.", {
    cause: Object.assign(new Error("Refused by PostgreSQL."), {
      code,
      table,
      constraint,
    }),
  });
  safe.stack = `${safe.name}: ${safe.message}\n${error.stack
    ?.split("\n")
    .filter((line) => /^\s+at /.test(line))
    .join("\n")}`;
  return safe;
}

/** What a service works with: one open transaction, limited to one institute. */
export type TenantScope = { tenantId: string; tx: Transaction };

/**
 * `withTenant` is the only way to an institute's rows. `logins` has no scope, so row-level security shows it no
 * institute table at all; src/modules/identity uses it for the login tables.
 */
export function createDatabase(connectionString: string, max = 10) {
  const pool = new Pool({
    connectionString,
    max,
    connectionTimeoutMillis: 5_000,
  });
  // Without a listener, a dropped idle connection would end the process.
  pool.on("error", (error) => logError("database_pool_error", error));
  const db = connect(pool);

  return {
    logins: db,

    /** The scope is local to the transaction, so it ends with it, whether that commits or fails. */
    async withTenant<T>(
      tenantId: string,
      work: (scope: TenantScope) => Promise<T>,
    ): Promise<T> {
      z.uuid().parse(tenantId);
      try {
        return await db.transaction(async (tx) => {
          await tx.execute(
            sql`select set_config('app.tenant_id', ${tenantId}, true)`,
          );
          return work({ tenantId, tx });
        });
      } catch (error) {
        throw withoutValues(error);
      }
    },

    /** False when row-level security would not bind this connection: a superuser, a bypass role or a table owner. */
    async isRestricted(): Promise<boolean> {
      const { rows } = await pool.query<{ restricted: boolean }>(`
        select not (r.rolsuper or r.rolbypassrls) and not exists (
          select from pg_class c
          where c.relnamespace = 'public'::regnamespace
            and c.relkind in ('r', 'p')
            and pg_has_role(r.oid, c.relowner, 'member')
        ) as restricted
        from pg_roles r where r.rolname = current_user`);
      return rows[0]?.restricted === true;
    },

    close: () => pool.end(),
  };
}

export type AppDatabase = ReturnType<typeof createDatabase>;

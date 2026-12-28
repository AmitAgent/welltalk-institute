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

/** What a service works with: one open transaction, limited to one institute. */
export type TenantScope = { tenantId: string; tx: Transaction };

/**
 * There is deliberately no way to get an unscoped query from here: `withTenant` is the only way in.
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
    /** The scope is local to the transaction, so it ends with it, whether that commits or fails. */
    async withTenant<T>(
      tenantId: string,
      work: (scope: TenantScope) => Promise<T>,
    ): Promise<T> {
      z.uuid().parse(tenantId);
      return db.transaction(async (tx) => {
        await tx.execute(
          sql`select set_config('app.tenant_id', ${tenantId}, true)`,
        );
        return work({ tenantId, tx });
      });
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

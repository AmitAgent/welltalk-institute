import { getDatabase } from "@/db";
import { getEnv } from "@/lib/env";
import { logError } from "@/lib/log";

async function check() {
  getEnv();
  const restricted = await getDatabase()
    .isRestricted()
    .catch((error: unknown) => {
      logError("database_unreachable_at_start", error);
      return true;
    });
  if (!restricted)
    throw new Error(
      "DATABASE_URL must use the restricted role welltalk_app, not an owner or superuser.",
    );
}

/**
 * Stops the server when settings are wrong or the database role would escape row-level security.
 * A database that is only unreachable does not stop it: that can pass, and /api/health reports it.
 */
export async function checkStartup() {
  try {
    await check();
  } catch (error) {
    // Next.js would keep running and answer 500 to everything. These messages hold no values, so they are safe.
    console.error(error instanceof Error ? error.message : "Startup failed.");
    process.exit(1);
  }
}

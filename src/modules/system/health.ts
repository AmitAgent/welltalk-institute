import { getDatabase } from "@/db";
import { logError } from "@/lib/log";

/** Healthy means the database answers and row-level security binds the app's role. */
export async function isHealthy(): Promise<boolean> {
  try {
    if (await getDatabase().isRestricted()) return true;
    logError("database_role_not_restricted", null);
  } catch (error) {
    logError("health_check_failed", error);
  }
  return false;
}

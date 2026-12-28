import { getEnv } from "@/lib/env";
import { createDatabase, type AppDatabase } from "./database";

export { withoutValues, type TenantScope } from "./database";

// Kept on globalThis so a hot reload in development does not open another pool.
const holder = globalThis as { welltalkDatabase?: AppDatabase };

export const getDatabase = () =>
  (holder.welltalkDatabase ??= createDatabase(getEnv().DATABASE_URL));

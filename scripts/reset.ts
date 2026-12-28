import { loadEnvFile, requireSetting } from "./lib/env";
import { resetDatabase } from "./lib/migrations";

loadEnvFile();
await resetDatabase(requireSetting("DATABASE_OWNER_URL"));
console.log(
  "The local database is empty and migrated. Run npm run db:seed for sample data.",
);

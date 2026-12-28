import { loadEnvFile, requireSetting } from "./lib/env";
import { migrateUp } from "./lib/migrations";

loadEnvFile();
await migrateUp(requireSetting("DATABASE_OWNER_URL"));
console.log("Migrations are up to date.");

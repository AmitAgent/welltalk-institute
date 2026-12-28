import { loadEnvFile, requireSetting } from "./lib/env";
import { rollbackLast } from "./lib/migrations";

loadEnvFile();
const tag = await rollbackLast(requireSetting("DATABASE_OWNER_URL"));
console.log(tag ? `Rolled back ${tag}.` : "There is nothing to roll back.");

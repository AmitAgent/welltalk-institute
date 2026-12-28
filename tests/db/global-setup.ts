import { loadEnvFile, requireSetting } from "../../scripts/lib/env";
import { resetDatabase } from "../../scripts/lib/migrations";

export default async function setup() {
  loadEnvFile();
  await resetDatabase(requireSetting("TEST_DATABASE_OWNER_URL"));
}

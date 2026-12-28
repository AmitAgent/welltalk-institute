import { randomUUID } from "node:crypto";
import { loadEnvFile, requireSetting } from "../../scripts/lib/env";

/** The services read these. They run as the restricted role, like the app; each test file has its own institute. */
loadEnvFile();
Object.assign(process.env, {
  DATABASE_URL: requireSetting("TEST_DATABASE_URL"),
  AUTH_SECRET: "only-for-tests-only-for-tests-only",
  APP_URL: "http://localhost:3000",
  INSTITUTE_ID: randomUUID(),
  CLIENT_IP_HEADER: "x-client-ip",
});

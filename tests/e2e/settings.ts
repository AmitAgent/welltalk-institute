import { loadEnvFile, requireSetting } from "../../scripts/lib/env";

loadEnvFile();
export const PORT = 3105;
export const DEV_PORT = 3106;

/** The servers under test and the tests themselves use the same settings, with the restricted database role. */
export const SETTINGS = {
  DATABASE_URL: requireSetting("E2E_DATABASE_URL"),
  AUTH_SECRET: "only-for-tests-only-for-tests-only",
  APP_URL: `http://127.0.0.1:${PORT}`,
  INSTITUTE_ID: "00000000-0000-4000-8000-00000000e2e0",
  CLIENT_IP_HEADER: "x-client-ip",
};
Object.assign(process.env, SETTINGS);

export const ownerUrl = () => requireSetting("E2E_DATABASE_OWNER_URL");

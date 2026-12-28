import { loadEnvFile, requireSetting } from "../../scripts/lib/env";

loadEnvFile();
export const PORT = 3105;
export const DEV_PORT = 3106;
/** The same app and database with the mock AI. On the main port AI is off. */
export const AI_PORT = 3107;

/** The servers under test and the tests themselves use the same settings, with the restricted database role. */
export const SETTINGS = {
  DATABASE_URL: requireSetting("E2E_DATABASE_URL"),
  AUTH_SECRET: "only-for-tests-only-for-tests-only",
  APP_URL: `http://127.0.0.1:${PORT}`,
  INSTITUTE_ID: "00000000-0000-4000-8000-00000000e2e0",
  CLIENT_IP_HEADER: "x-client-ip",
  AI_TEXT_PROVIDER: "off",
  /** Uploaded in tests. Git ignores it, and Playwright empties it before each run. */
  FILES_FOLDER: "test-results/files",
};
export const AI_SETTINGS = {
  ...SETTINGS,
  APP_URL: `http://127.0.0.1:${AI_PORT}`,
  AI_TEXT_PROVIDER: "mock",
};
Object.assign(process.env, SETTINGS);

export const ownerUrl = () => requireSetting("E2E_DATABASE_OWNER_URL");

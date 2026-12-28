import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { Client, escapeIdentifier } from "pg";
import { requireSetting } from "./env";
import { assertDemo, DEMO_DATABASE } from "./guard";

/** Everything the demo writes on this computer. Git ignores the folder. */
export const DEMO_FOLDER = ".demo";
export const DEMO_ENV = join(DEMO_FOLDER, "env");
export const DEMO_LOGINS = join(DEMO_FOLDER, "logins.txt");
export const DEMO_FILES = join(DEMO_FOLDER, "files");
export const DEMO_PORT = 3100;
const DEMO_INSTITUTE = "00000000-0000-4000-8000-00000000de30";

const SERVER = "127.0.0.1:5434";

/** Built from fixed parts. DATABASE_URL and DATABASE_OWNER_URL are never read, so they cannot be used by mistake. */
export function demoUrls(
  owner = requireSetting("DB_OWNER_PASSWORD"),
  app = requireSetting("DB_APP_PASSWORD"),
) {
  const url = (role: string, password: string) =>
    `postgresql://${role}:${encodeURIComponent(password)}@${SERVER}/${DEMO_DATABASE}`;
  const urls = {
    owner: url("welltalk_owner", owner),
    app: url("welltalk_app", app),
  };
  assertDemo(urls.owner);
  assertDemo(urls.app);
  return urls;
}

/** Settings for the app and for filling the demo. AI is off, whatever .env says. */
export const demoSettings = (): Record<string, string> => ({
  DATABASE_URL: demoUrls().app,
  AUTH_SECRET: randomBytes(24).toString("hex"),
  APP_URL: `http://localhost:${DEMO_PORT}`,
  INSTITUTE_ID: DEMO_INSTITUTE,
  FILES_FOLDER: DEMO_FILES,
  SAMPLE_DATA: "yes",
  AI_TEXT_PROVIDER: "off",
  AI_TEXT_API_KEY: "",
});

/** Null when the demo was not made on this computer, or was not finished. */
export const readDemoSettings = () =>
  existsSync(DEMO_ENV) && existsSync(DEMO_LOGINS)
    ? (parseEnv(readFileSync(DEMO_ENV, "utf8")) as Record<string, string>)
    : null;

export const removeDemoFolder = () =>
  rmSync(DEMO_FOLDER, { recursive: true, force: true });

/**
 * Makes the empty demo database when it is not there. Only this needs the server's own admin role; it creates and
 * never changes or removes anything. Says whether it was new.
 */
export async function createDemoDatabase(): Promise<boolean> {
  const client = new Client({
    connectionString: `postgresql://postgres:${encodeURIComponent(requireSetting("POSTGRES_ADMIN_PASSWORD"))}@${SERVER}/postgres`,
    connectionTimeoutMillis: 5_000,
  });
  await client.connect();
  try {
    const { rows } = await client.query(
      "select 1 from pg_database where datname = $1",
      [DEMO_DATABASE],
    );
    if (rows.length > 0) return false;
    const name = escapeIdentifier(DEMO_DATABASE);
    await client.query(`create database ${name} owner welltalk_owner`);
    await client.query(`revoke all on database ${name} from public`);
    await client.query(`grant connect on database ${name} to welltalk_app`);
    return true;
  } finally {
    await client.end();
  }
}

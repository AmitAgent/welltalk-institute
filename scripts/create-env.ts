import { randomBytes, randomUUID } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { parseEnv } from "node:util";

const secret = () => randomBytes(24).toString("hex");
const exists = existsSync(".env");
const present = exists ? parseEnv(readFileSync(".env", "utf8")) : {};
if (exists && !(present.DB_OWNER_PASSWORD && present.DB_APP_PASSWORD)) {
  console.error(
    ".env has no DB_OWNER_PASSWORD or DB_APP_PASSWORD, so nothing was changed: new ones would not match the database.",
  );
  process.exit(1);
}
const owner = present.DB_OWNER_PASSWORD ?? secret();
const app = present.DB_APP_PASSWORD ?? secret();
const url = (role: string, password: string, database: string) =>
  `postgresql://${role}:${password}@127.0.0.1:5434/${database}`;

const settings: Record<string, string> = {
  DATABASE_URL: url("welltalk_app", app, "welltalk_dev"),
  DATABASE_OWNER_URL: url("welltalk_owner", owner, "welltalk_dev"),
  AUTH_SECRET: secret(),
  APP_URL: "http://localhost:3000",
  INSTITUTE_ID: randomUUID(),
  TEST_DATABASE_URL: url("welltalk_app", app, "welltalk_test"),
  TEST_DATABASE_OWNER_URL: url("welltalk_owner", owner, "welltalk_test"),
  E2E_DATABASE_URL: url("welltalk_app", app, "welltalk_e2e"),
  E2E_DATABASE_OWNER_URL: url("welltalk_owner", owner, "welltalk_e2e"),
  POSTGRES_ADMIN_PASSWORD: secret(),
  DB_OWNER_PASSWORD: owner,
  DB_APP_PASSWORD: app,
};

// A line that exists is never changed: its password belongs to a database that exists.
const missing = Object.entries(settings).filter(([name]) => !(name in present));
const lines = missing.map(([name, value]) => `${name}=${value}\n`).join("");
if (!exists) {
  writeFileSync(".env", lines, { flag: "wx", mode: 0o600 });
  console.log("Wrote .env with random local passwords.");
} else if (missing.length > 0) {
  const endsWell = readFileSync(".env", "utf8").endsWith("\n");
  appendFileSync(".env", (endsWell ? "" : "\n") + lines);
  console.log(
    `Added to .env: ${missing.map(([name]) => name).join(", ")}. The other lines are unchanged.`,
  );
} else console.log(".env is complete. Nothing was changed.");

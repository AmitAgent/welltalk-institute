import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const password = () => randomBytes(24).toString("hex");
const owner = password();
const app = password();
const url = (role: string, secret: string, database: string) =>
  `postgresql://${role}:${secret}@127.0.0.1:5434/${database}`;

const settings = {
  DATABASE_URL: url("welltalk_app", app, "welltalk_dev"),
  DATABASE_OWNER_URL: url("welltalk_owner", owner, "welltalk_dev"),
  TEST_DATABASE_URL: url("welltalk_app", app, "welltalk_test"),
  TEST_DATABASE_OWNER_URL: url("welltalk_owner", owner, "welltalk_test"),
  E2E_DATABASE_URL: url("welltalk_app", app, "welltalk_e2e"),
  POSTGRES_ADMIN_PASSWORD: password(),
  DB_OWNER_PASSWORD: owner,
  DB_APP_PASSWORD: app,
};

try {
  // "wx" fails if the file exists: new passwords would not match an existing database.
  writeFileSync(
    ".env",
    Object.entries(settings)
      .map(([name, value]) => `${name}=${value}\n`)
      .join(""),
    { flag: "wx", mode: 0o600 },
  );
  console.log("Wrote .env with random local passwords.");
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  console.log(".env already exists. Nothing was changed.");
}

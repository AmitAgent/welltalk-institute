import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import {
  createDemoDatabase,
  DEMO_ENV,
  DEMO_FOLDER,
  DEMO_LOGINS,
  DEMO_PORT,
  demoSettings,
  demoUrls,
  readDemoSettings,
  removeDemoFolder,
} from "./lib/demo";
import { loadEnvFile } from "./lib/env";
import { resetDemoDatabase } from "./lib/migrations";

/**
 * npm run demo:up     makes the demo database and fills it, once
 * npm run demo:reset  builds only the demo database again
 * npm run demo:start  starts the app with it
 */

const HOW_TO_START = `
Start it:   npm run demo:start (if it is running, stop it with Ctrl+C first)
Open:       http://localhost:${DEMO_PORT}
Logins:     ${DEMO_LOGINS} (only on this computer, git ignores it)

Once before the meeting: sign in as the Director. WellTalk asks for two-factor. Scan the square with an authenticator
app on your phone, type the 6 digits, and keep the backup codes. After "npm run demo:reset" you do this again, and
delete the old entry in the app.
`;

async function make() {
  const urls = demoUrls();
  try {
    await createDemoDatabase();
  } catch (error) {
    if ((error as { code?: string }).code !== "ECONNREFUSED") throw error;
    console.log("The local database is not running. Starting it.");
    const { status } = spawnSync("npm", ["run", "-s", "db:up"], {
      stdio: "inherit",
    });
    if (status !== 0)
      throw new Error("The database did not start. Is Docker running?");
    await createDemoDatabase();
  }
  console.log("Building the demo database. This takes a few seconds.");
  removeDemoFolder();
  await resetDemoDatabase(urls.owner);
  const settings = demoSettings();
  Object.assign(process.env, settings);
  mkdirSync(DEMO_FOLDER, { mode: 0o700 });
  writeFileSync(
    DEMO_ENV,
    Object.entries(settings)
      .map(([name, value]) => `${name}=${value}\n`)
      .join(""),
    { mode: 0o600 },
  );
  // Read only now: the app's modules use the settings above.
  const { fillDemo } = await import("./demo/fill");
  // Written last, so a demo that was not finished is never taken for a ready one.
  writeFileSync(DEMO_LOGINS, await fillDemo(urls.owner), { mode: 0o600 });
}

function start() {
  const settings = readDemoSettings();
  if (!settings) {
    console.error("There is no demo yet. Run npm run demo:up first.");
    process.exitCode = 1;
    return;
  }
  const env = { ...process.env, ...settings, NODE_ENV: "production" as const };
  console.log("Preparing the app.");
  const built = spawnSync("npx", ["next", "build"], { env, encoding: "utf8" });
  if (built.status !== 0) {
    console.error(built.stdout, built.stderr);
    process.exitCode = 1;
    return;
  }
  const app = spawn(
    "npx",
    ["next", "start", "-H", "127.0.0.1", "-p", String(DEMO_PORT)],
    { env, stdio: "inherit" },
  );
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.on(signal, () => app.kill(signal));
  app.on("exit", (code) => (process.exitCode = code ?? 0));
}

if (!existsSync(".env")) {
  console.error("There is no .env yet. Run npm run env:create first.");
  process.exit(1);
}
loadEnvFile();
switch (process.argv[2]) {
  case "up":
    if (readDemoSettings())
      console.log(
        "The demo is there already, so nothing was changed. npm run demo:reset builds it again.",
      );
    else await make();
    console.log(HOW_TO_START);
    break;
  case "reset":
    await make();
    console.log(HOW_TO_START);
    break;
  case "start":
    start();
    break;
  default:
    console.error("Use npm run demo:up, demo:reset or demo:start.");
    process.exitCode = 1;
}

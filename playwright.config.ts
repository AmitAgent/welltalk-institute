import { defineConfig } from "@playwright/test";
import {
  AI_PORT,
  AI_SETTINGS,
  DEV_PORT,
  PORT as port,
  SETTINGS as env,
} from "./tests/e2e/settings";

const chromium = { browserName: "chromium" } as const;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  use: { baseURL: `http://127.0.0.1:${port}`, trace: "retain-on-failure" },
  projects: [
    {
      name: "phone-390",
      testIgnore: /(security|picture|pages)\.spec\.ts/,
      use: {
        ...chromium,
        viewport: { width: 390, height: 844 },
        hasTouch: true,
      },
    },
    {
      name: "tablet",
      testIgnore: /(security|picture|pages|phone)\.spec\.ts/,
      use: { ...chromium, viewport: { width: 820, height: 1180 } },
    },
    {
      name: "desktop",
      testIgnore: /phone\.spec\.ts/,
      use: { ...chromium, viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: [
    {
      // The real build: run `npm run build` first.
      command: `npx next start -H 127.0.0.1 -p ${port}`,
      url: `http://127.0.0.1:${port}/api/health`,
      env,
      timeout: 30_000,
    },
    {
      command: `npx next start -H 127.0.0.1 -p ${AI_PORT}`,
      url: `http://127.0.0.1:${AI_PORT}/api/health`,
      env: AI_SETTINGS,
      timeout: 30_000,
    },
    {
      // The component page exists only here. Next.js allows one of these per folder, so stop `npm run dev` first.
      command: `npx next dev -H 127.0.0.1 -p ${DEV_PORT}`,
      url: `http://127.0.0.1:${DEV_PORT}/dev/components`,
      env,
      timeout: 60_000,
    },
  ],
});

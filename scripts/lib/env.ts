import { existsSync } from "node:fs";

/** Settings already in the environment win over the file. */
export function loadEnvFile() {
  if (existsSync(".env")) process.loadEnvFile(".env");
}

export function requireSetting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. See docs/SETUP.md.`);
  return value;
}

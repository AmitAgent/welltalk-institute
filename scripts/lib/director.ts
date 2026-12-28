import { parseArgs } from "node:util";
import { ZodError } from "zod";
import { createDatabase, type AppDatabase } from "@/db/database";
import { getEnv } from "@/lib/env";
import { ScriptRefused } from "@/modules/identity/director-scripts";
import { loadEnvFile, requireSetting } from "./env";

/**
 * Runs with the table owner's role, against the institute in INSTITUTE_ID. Only someone who can already reach the
 * server's settings can do this. `work` returns the text to print, or null when an option is missing.
 */
export async function runDirectorScript(
  usage: string,
  options: Record<string, { type: "string" | "boolean" }>,
  work: (
    database: AppDatabase,
    tenantId: string,
    options: Record<string, unknown>,
  ) => Promise<string | null>,
) {
  let database: AppDatabase | undefined;
  try {
    loadEnvFile();
    const { values } = parseArgs({ options });
    database = createDatabase(requireSetting("DATABASE_OWNER_URL"), 1);
    const text = await work(database, getEnv().INSTITUTE_ID, values);
    if (text) console.log(`\n${text}\n`);
    else {
      console.error(`Use: ${usage}`);
      process.exitCode = 1;
    }
  } catch (error) {
    if (error instanceof ZodError)
      console.error(error.issues.map((issue) => issue.message).join("\n"));
    else if (error instanceof ScriptRefused) console.error(error.message);
    else if ((error as { code?: string }).code?.startsWith("ERR_PARSE_ARGS"))
      console.error(`Use: ${usage}`);
    else console.error(error);
    process.exitCode = 1;
  } finally {
    await database?.close();
  }
}

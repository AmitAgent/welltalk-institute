import type { Client } from "pg";

const HOSTS = ["127.0.0.1", "localhost"];
const PORT = "5434";
const DATABASES = ["welltalk_dev", "welltalk_test", "welltalk_e2e"];
/** The demo commands may touch this one and no other, and no other command may touch it. */
export const DEMO_DATABASE = "welltalk_demo";

/**
 * For anything that removes or invents data. Checks the address AND the database name, because other
 * projects on the same machine are "local" too. The message never includes the URL, which holds a password.
 */
export function assertDisposable(
  connectionString: string,
  nodeEnv = process.env.NODE_ENV,
  allowed = DATABASES,
) {
  const refuse = (why: string): never => {
    throw new Error(`Refused: ${why}. Nothing was changed.`);
  };
  if (nodeEnv === "production") refuse("NODE_ENV is production");
  if (!URL.canParse(connectionString))
    refuse("the database address is not valid");
  const url = new URL(connectionString);
  // The driver lets ?host= and ?port= override the address, which would defeat the checks below.
  if (url.search) refuse("the database address has extra options");
  if (!HOSTS.includes(url.hostname) || url.port !== PORT)
    refuse(`the address is not this machine on port ${PORT}`);
  if (!allowed.includes(url.pathname.slice(1)))
    refuse(
      allowed.length === 1
        ? `the database is not ${allowed[0]}`
        : `the database is not one of ${allowed.join(", ")}`,
    );
}
export const assertDemo = (
  connectionString: string,
  nodeEnv = process.env.NODE_ENV,
) => assertDisposable(connectionString, nodeEnv, [DEMO_DATABASE]);

/** Asks the server itself, once connected. */
export async function assertConnectedToDisposable(
  client: Client,
  allowed = DATABASES,
) {
  const { rows } = await client.query<{ name: string }>(
    "select current_database() as name",
  );
  if (!allowed.includes(rows[0]?.name ?? ""))
    throw new Error(
      "Refused: connected to an unexpected database. Nothing was changed.",
    );
}

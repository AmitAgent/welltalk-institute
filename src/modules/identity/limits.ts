import { createHmac } from "node:crypto";
import { eq, lt, sql } from "drizzle-orm";
import { getDatabase } from "@/db";
import { rateLimits } from "@/db/schema";
import { getEnv } from "@/lib/env";

const WINDOW_MINUTES = 15;

/** Tries allowed in 15 minutes. */
export const LIMITS = {
  /** Strict: one person's password. Cleared when they sign in. */
  account: 5,
  /** Strict: typing the current password again while signed in. */
  confirm: 5,
  /** Loose: a whole class signs in from one Wi-Fi address. */
  address: 150,
  /** Used instead of `address` when no trusted proxy tells us who is asking: everyone shares it. */
  everyone: 600,
} as const;
type Kind = keyof typeof LIMITS;

const keyFor = (kind: Kind, subject: string) =>
  createHmac("sha256", getEnv().AUTH_SECRET)
    .update(`limit:${kind}:${subject}`)
    .digest("hex");

/** Counts one try and says whether it is allowed. One statement, so parallel tries cannot slip past. */
export async function allowTry(kind: Kind, subject: string): Promise<boolean> {
  const { logins } = getDatabase();
  const old = sql`now() - make_interval(mins => ${WINDOW_MINUTES})`;
  const startsAgain = sql`${rateLimits.windowStartedAt} < ${old}`;
  const [row] = await logins
    .insert(rateLimits)
    .values({ key: keyFor(kind, subject), count: 1 })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${startsAgain} then 1 else ${rateLimits.count} + 1 end`,
        windowStartedAt: sql`case when ${startsAgain} then now() else ${rateLimits.windowStartedAt} end`,
      },
    })
    .returning({ count: rateLimits.count });
  if (row!.count === 1)
    await logins.delete(rateLimits).where(lt(rateLimits.windowStartedAt, old));
  return row!.count <= LIMITS[kind];
}

export async function clearTries(kind: Kind, subject: string) {
  await getDatabase()
    .logins.delete(rateLimits)
    .where(eq(rateLimits.key, keyFor(kind, subject)));
}

/** Only the header our own proxy sets is believed. A visitor can write any other header. */
export function allowTryFrom(request: Headers): Promise<boolean> {
  const { CLIENT_IP_HEADER } = getEnv();
  const address =
    CLIENT_IP_HEADER &&
    request.get(CLIENT_IP_HEADER)?.split(",").at(-1)?.trim();
  return address
    ? allowTry("address", address)
    : allowTry("everyone", "everyone");
}

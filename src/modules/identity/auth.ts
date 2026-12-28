import { betterAuth } from "better-auth";
import { getSessionCookie } from "better-auth/cookies";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import { and, eq, isNull } from "drizzle-orm";
import { getDatabase, withoutValues } from "@/db";
import {
  accounts,
  memberships,
  sessions,
  twoFactors,
  users,
  verifications,
} from "@/db/schema";
import { getEnv } from "@/lib/env";
import { logError } from "@/lib/log";
import { PASSWORD_MAX, PASSWORD_MIN } from "./password-rules";

export const SESSION_DAYS = 7;
const COOKIE_PREFIX = "welltalk";

const hasActiveMembership = (userId: string) =>
  getDatabase().withTenant(getEnv().INSTITUTE_ID, async ({ tenantId, tx }) => {
    const rows = await tx
      .select({ id: memberships.id })
      .from(memberships)
      .where(
        and(
          eq(memberships.tenantId, tenantId),
          eq(memberships.userId, userId),
          isNull(memberships.endedAt),
        ),
      );
    return rows.length > 0;
  });

/**
 * Better Auth handles passwords, sessions and two-factor. Its own HTTP routes are deliberately not mounted: they would
 * let a Director switch two-factor off, or anyone change their email. Only our services call `api`, and because the
 * library's rate limits work on those routes only, ./limits.ts does that job.
 *
 * To add phone sign-in (decision D2): add the library's phone-number plugin here and a second form on the sign-in
 * page. Memberships, access and limits do not depend on email.
 */
function createAuth() {
  const env = getEnv();
  return betterAuth({
    appName: "WellTalk",
    secret: env.AUTH_SECRET,
    baseURL: env.APP_URL,
    database: drizzleAdapter(getDatabase().logins, {
      provider: "pg",
      transaction: true,
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
        twoFactor: twoFactors,
      },
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: PASSWORD_MIN,
      maxPasswordLength: PASSWORD_MAX,
    },
    // Counted from sign-in and not extended, so the last day is always known.
    session: {
      expiresIn: SESSION_DAYS * 24 * 60 * 60,
      disableSessionRefresh: true,
    },
    verification: { storeIdentifier: "hashed" },
    databaseHooks: {
      session: {
        create: {
          // Runs for every new session, whichever way the person signs in.
          before: async (session) => {
            if (!(await hasActiveMembership(session.userId))) return false;
            return { data: { ...session, ipAddress: null, userAgent: null } };
          },
        },
      },
    },
    advanced: {
      cookiePrefix: COOKIE_PREFIX,
      useSecureCookies: env.APP_URL.startsWith("https:"),
      database: { generateId: "uuid" },
      ipAddress: { disableIpTracking: true },
    },
    // The library's messages can hold personal data, so only the fact is logged.
    logger: {
      level: "error",
      log: () => logError("auth_library_error", null),
    },
    telemetry: { enabled: false },
    plugins: [
      twoFactor({ accountLockout: { maxFailedAttempts: 5 } }),
      nextCookies(), // must stay last
    ],
  });
}

const holder = globalThis as {
  welltalkAuth?: ReturnType<typeof createAuth>;
};
export const getAuth = () => (holder.welltalkAuth ??= createAuth());

/** For calls where nothing can be refused, only fail. Errors leave without the values they were about. */
export const callAuth = async <T>(
  work: (api: ReturnType<typeof getAuth>["api"]) => Promise<T>,
): Promise<T> => {
  try {
    return await work(getAuth().api);
  } catch (error) {
    throw withoutValues(error);
  }
};

/** True when the browser still sends a session cookie. With no live session, it means that session has ended. */
export const sentSessionCookie = (request: Headers) =>
  getSessionCookie(request, { cookiePrefix: COOKIE_PREFIX }) !== null;

/** The library's error code, or a rethrow when it was not a refusal but a fault. */
export function refusalCode(error: unknown): string {
  const { body, statusCode } = error as {
    body?: { code?: string };
    statusCode?: number;
  };
  if (body?.code && statusCode && statusCode < 500) return body.code;
  if (body?.code === "FAILED_TO_CREATE_SESSION") return body.code;
  throw withoutValues(error);
}

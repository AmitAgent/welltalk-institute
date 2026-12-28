import { and, eq, inArray } from "drizzle-orm";
import { getDatabase } from "@/db";
import { sessions } from "@/db/schema";
import { AccessError, type Access } from "@/modules/access";
import { writeAudit, type AuditEntry } from "@/modules/audit";
import { getAuth, refusalCode } from "./auth";
import { allowTry, clearTries } from "./limits";
import { newPasswordSchema } from "./password-rules";

/** Everything here acts on the signed-in person's own login. */

const audit = (access: Access, action: AuditEntry["action"]) =>
  getDatabase().withTenant(access.tenantId, (scope) =>
    writeAudit(scope, {
      actorMembershipId: access.membershipId,
      action,
      resourceType: "person",
      resourceId: access.membershipId,
    }),
  );

type Refusal = { ok: false; why: "wrong" | "limited" };
type Outcome<T> = ({ ok: true } & T) | Refusal;

/** For actions that ask for the current password again. */
async function withPassword<T extends object>(
  access: Access,
  work: () => Promise<T>,
): Promise<Outcome<T>> {
  if (!(await allowTry("confirm", access.userId)))
    return { ok: false, why: "limited" };
  try {
    const result = await work();
    await clearTries("confirm", access.userId);
    return { ok: true, ...result };
  } catch (error) {
    if (refusalCode(error) === "INVALID_PASSWORD")
      return { ok: false, why: "wrong" };
    throw error;
  }
}

/** Ends every other session. */
export async function changePassword(
  access: Access,
  input: { currentPassword: string; newPassword: string },
  request: Headers,
) {
  const newPassword = newPasswordSchema.parse(input.newPassword);
  const outcome = await withPassword(access, async () => {
    await getAuth().api.changePassword({
      body: {
        currentPassword: input.currentPassword,
        newPassword,
        revokeOtherSessions: true,
      },
      headers: request,
    });
    return {};
  });
  if (outcome.ok) await audit(access, "password.changed");
  return outcome;
}

function requireDirector(access: Access) {
  if (!access.roles.includes("director")) throw new AccessError("forbidden");
}

/** Step 1: a new secret and backup codes. Nothing is switched on until a code from the app is confirmed. */
export async function startTwoFactor(
  access: Access,
  password: string,
  request: Headers,
) {
  requireDirector(access);
  if (!access.needsTwoFactor) throw new AccessError("forbidden");
  return withPassword(access, async () => {
    const result = await getAuth().api.enableTwoFactor({
      body: { password, method: "totp" },
      headers: request,
    });
    if (result.method !== "totp") throw new Error("Expected an app secret.");
    return { uri: result.totpURI, backupCodes: result.backupCodes };
  });
}

/** Step 2. Also ends every other session, because those were opened with a password alone. */
export async function confirmTwoFactor(
  access: Access,
  code: string,
  request: Headers,
): Promise<{ ok: true } | Refusal> {
  requireDirector(access);
  if (!access.needsTwoFactor) throw new AccessError("forbidden");
  if (!(await allowTry("confirm", access.userId)))
    return { ok: false, why: "limited" };
  const { logins } = getDatabase();
  const open = await logins
    .select({ id: sessions.id })
    .from(sessions)
    .where(eq(sessions.userId, access.userId));
  try {
    // The library replaces this session with a new one.
    await getAuth().api.verifyTOTP({
      body: { code: code.replace(/\s/g, "") },
      headers: request,
    });
  } catch (error) {
    refusalCode(error);
    return { ok: false, why: "wrong" };
  }
  await logins.delete(sessions).where(
    and(
      eq(sessions.userId, access.userId),
      inArray(
        sessions.id,
        open.map((session) => session.id),
      ),
    ),
  );
  await clearTries("confirm", access.userId);
  await audit(access, "two_factor.enabled");
  return { ok: true };
}

/**
 * For anyone with two-factor. The current code is asked as well, so a stolen password on an open computer is not enough
 * to get codes that open the account elsewhere. The new codes replace the old ones in one write.
 */
export async function renewBackupCodes(
  access: Access,
  input: { password: string; code: string },
  request: Headers,
): Promise<Outcome<{ backupCodes: string[] }> | { ok: false; why: "code" }> {
  if (!access.hasTwoFactor) throw new AccessError("forbidden");
  const { api } = getAuth();
  const { password } = input;
  try {
    // Wrong passwords and wrong codes count together: the library does not limit codes from someone signed in.
    const outcome = await withPassword(access, async () => {
      await api.verifyPassword({ body: { password }, headers: request });
      await api.verifyTOTP({
        body: { code: input.code.replace(/\s/g, "") },
        headers: request,
      });
      const { backupCodes } = await api.generateBackupCodes({
        body: { password },
        headers: request,
      });
      return { backupCodes };
    });
    if (outcome.ok) await audit(access, "two_factor.backup_codes_renewed");
    return outcome;
  } catch (error) {
    if (refusalCode(error) === "INVALID_CODE")
      return { ok: false, why: "code" };
    throw error;
  }
}

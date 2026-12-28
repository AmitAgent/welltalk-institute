import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDatabase } from "@/db";
import { memberships, users } from "@/db/schema";
import { getEnv } from "@/lib/env";
import { memberFor } from "@/modules/access/readiness";
import { writeAudit } from "@/modules/audit";
import { callAuth, getAuth, refusalCode } from "./auth";
import { allowTry, allowTryFrom, clearTries } from "./limits";
import { emailSchema, PASSWORD_MAX } from "./password-rules";

const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(PASSWORD_MAX),
});

export type SignInResult =
  | "signed_in"
  | "needs_code"
  | "wrong"
  | "limited"
  | "access_ended"
  | "not_ready";

/** "wrong" never says whether the email exists, and an unknown email is limited like a real one. */
export async function signIn(
  input: { email: string; password: string },
  request: Headers,
): Promise<SignInResult> {
  if (!(await allowTryFrom(request))) return "limited";
  const parsed = signInSchema.safeParse(input);
  if (!parsed.success) return "wrong";
  const { email, password } = parsed.data;
  if (!(await allowTry("account", email))) return "limited";
  try {
    const result = await getAuth().api.signInEmail({
      body: { email, password },
      headers: request,
    });
    await clearTries("account", email);
    return "twoFactorRedirect" in result ? "needs_code" : "signed_in";
  } catch (error) {
    // Only reached with the right password, so it tells a stranger nothing.
    return refusalCode(error) === "FAILED_TO_CREATE_SESSION"
      ? whyRefused(email)
      : "wrong";
  }
}

async function whyRefused(email: string) {
  const { INSTITUTE_ID } = getEnv();
  const [login] = await getDatabase()
    .logins.select({ id: users.id })
    .from(users)
    .where(eq(users.email, email));
  const member = await getDatabase().withTenant(INSTITUTE_ID, (scope) =>
    memberFor(scope, login!.id),
  );
  return member.ok ? "access_ended" : member.why;
}

export type CodeResult = "signed_in" | "wrong" | "limited" | "start_again";

/** The second step for a Director. The library also locks the account after five wrong codes. */
export async function signInWithCode(
  { code, backup }: { code: string; backup: boolean },
  request: Headers,
): Promise<CodeResult> {
  if (!(await allowTryFrom(request))) return "limited";
  const { api } = getAuth();
  const body = { code: code.replace(/\s/g, "") };
  if (!body.code || body.code.length > 32) return "wrong";
  try {
    if (!backup) {
      await api.verifyTOTP({ body, headers: request });
      return "signed_in";
    }
    const { user } = await api.verifyBackupCode({ body, headers: request });
    await getDatabase().withTenant(getEnv().INSTITUTE_ID, async (scope) => {
      const [person] = await scope.tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(
          and(
            eq(memberships.tenantId, scope.tenantId),
            eq(memberships.userId, user.id),
          ),
        );
      await writeAudit(scope, {
        actorMembershipId: person!.id,
        action: "two_factor.backup_code_used",
        resourceType: "person",
        resourceId: person!.id,
      });
    });
    return "signed_in";
  } catch (error) {
    const reason = refusalCode(error);
    if (reason === "INVALID_CODE" || reason === "INVALID_BACKUP_CODE")
      return "wrong";
    if (reason === "ACCOUNT_TEMPORARILY_LOCKED") return "limited";
    return "start_again";
  }
}

export async function signOut(request: Headers) {
  await callAuth((api) => api.signOut({ headers: request }));
}

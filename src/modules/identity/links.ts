import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { getDatabase, type TenantScope } from "@/db";
import {
  accessLinks,
  accounts,
  memberships,
  sessions,
  users,
} from "@/db/schema";
import { getEnv } from "@/lib/env";
import { needsOf } from "@/modules/access/readiness";
import { rolesOf } from "@/modules/access/roles";
import { writeAudit } from "@/modules/audit";
import { getAuth } from "./auth";
import { allowTryFrom, clearTries } from "./limits";
import { newPasswordSchema } from "./password-rules";

export type LinkPurpose = "invitation" | "password_reset";

/** Paths are here, so the two pages and the links cannot drift apart. */
const PAGES = { invitation: "/invitation", password_reset: "/reset-password" };
const VALID_DAYS = { invitation: 7, password_reset: 1 };

const hash = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const TOKEN = /^[A-Za-z0-9_-]{43}$/;

const isOpen = and(isNull(accessLinks.usedAt), isNull(accessLinks.revokedAt));

export type NewLink = { url: string; expiresAt: Date };

/**
 * Makes a link and cancels the person's earlier one of the same kind. The caller checks permission and holds a lock on
 * the membership. The token is after "#": browsers do not send that part, so it reaches no server log and no preview.
 */
export async function createLink(
  { tenantId, tx }: TenantScope,
  link: {
    membershipId: string;
    purpose: LinkPurpose;
    createdByMembershipId: string | null;
  },
): Promise<NewLink> {
  await tx
    .update(accessLinks)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(accessLinks.tenantId, tenantId),
        eq(accessLinks.membershipId, link.membershipId),
        eq(accessLinks.purpose, link.purpose),
        isOpen,
      ),
    );
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(
    Date.now() + VALID_DAYS[link.purpose] * 24 * 60 * 60 * 1000,
  );
  await tx
    .insert(accessLinks)
    .values({ ...link, tenantId, tokenHash: hash(token), expiresAt });
  return {
    url: `${new URL(PAGES[link.purpose], getEnv().APP_URL)}#${token}`,
    expiresAt,
  };
}

/** Why a link does not work. The person holds the token, so telling them is safe. */
export type LinkProblem =
  | "unknown"
  | "used"
  | "expired"
  | "cancelled"
  | "email_taken"
  | "limited"
  | "not_ready";

async function findProblem(
  { tenantId, tx }: TenantScope,
  purpose: LinkPurpose,
  token: string,
): Promise<LinkProblem | null> {
  const [link] = await tx
    .select()
    .from(accessLinks)
    .where(
      and(
        eq(accessLinks.tenantId, tenantId),
        eq(accessLinks.purpose, purpose),
        eq(accessLinks.tokenHash, hash(token)),
      ),
    );
  if (!link) return "unknown";
  if (link.usedAt) return "used";
  if (link.revokedAt) return "cancelled";
  return link.expiresAt <= new Date() ? "expired" : null;
}

export type LinkCheck =
  { ok: true; name: string; email: string } | { ok: false; why: LinkProblem };

/** For the page to greet the person. Does not use the link up. */
export async function checkLink(
  purpose: LinkPurpose,
  token: string,
  request: Headers,
): Promise<LinkCheck> {
  if (!(await allowTryFrom(request))) return { ok: false, why: "limited" };
  if (!TOKEN.test(token)) return { ok: false, why: "unknown" };
  return getDatabase().withTenant(getEnv().INSTITUTE_ID, async (scope) => {
    const why = await findProblem(scope, purpose, token);
    if (why) return { ok: false, why };
    const [person] = await scope.tx
      .select({
        id: memberships.id,
        name: memberships.name,
        email: memberships.email,
      })
      .from(accessLinks)
      .innerJoin(
        memberships,
        and(
          eq(memberships.tenantId, accessLinks.tenantId),
          eq(memberships.id, accessLinks.membershipId),
        ),
      )
      .where(eq(accessLinks.tokenHash, hash(token)));
    if ((await needsOf(scope, [person!.id])).size > 0)
      return { ok: false, why: "not_ready" };
    return { ok: true, name: person!.name, email: person!.email! };
  });
}

class LinkRefused extends Error {
  constructor(readonly why: LinkProblem) {
    super(why);
  }
}

/** Uses the link up and sets the password, together or not at all. Returns the email to sign in with. */
export async function redeemLink(
  purpose: LinkPurpose,
  token: string,
  newPassword: string,
  request: Headers,
): Promise<{ ok: true; email: string } | { ok: false; why: LinkProblem }> {
  const password = newPasswordSchema.parse(newPassword);
  const check = await checkLink(purpose, token, request);
  if (!check.ok) return check;
  // Slow on purpose, so it runs before the transaction opens.
  const passwordHash = await (await getAuth().$context).password.hash(password);

  try {
    const email = await getDatabase().withTenant(
      getEnv().INSTITUTE_ID,
      async (scope) => {
        const { tenantId, tx } = scope;
        // Of two people pressing at once, the second waits here and then finds nothing to use.
        const [link] = await tx
          .update(accessLinks)
          .set({ usedAt: new Date() })
          .where(
            and(
              eq(accessLinks.tenantId, tenantId),
              eq(accessLinks.purpose, purpose),
              eq(accessLinks.tokenHash, hash(token)),
              gt(accessLinks.expiresAt, sql`now()`),
              isOpen,
            ),
          )
          .returning();
        if (!link)
          throw new LinkRefused(
            (await findProblem(scope, purpose, token)) ?? "unknown",
          );
        const [person] = await tx
          .select()
          .from(memberships)
          .where(
            and(
              eq(memberships.tenantId, tenantId),
              eq(memberships.id, link.membershipId),
            ),
          )
          .for("update");
        if (!person?.email || person.endedAt)
          throw new LinkRefused("cancelled");
        if ((await needsOf(scope, [person.id])).size > 0)
          throw new LinkRefused("not_ready");

        if (purpose === "invitation")
          await createLogin(scope, person, passwordHash);
        else await replacePassword(scope, person, link, passwordHash);

        await writeAudit(scope, {
          actorMembershipId: person.id,
          action:
            purpose === "invitation"
              ? "invitation.accepted"
              : "password_reset.used",
          resourceType: "person",
          resourceId: person.id,
        });
        return person.email;
      },
    );
    await clearTries("account", email);
    return { ok: true, email };
  } catch (error) {
    if (error instanceof LinkRefused) return { ok: false, why: error.why };
    throw error;
  }
}

type Person = typeof memberships.$inferSelect;

/** An invitation only ever creates a login. It never touches one that exists. */
async function createLogin(
  { tenantId, tx }: TenantScope,
  person: Person,
  password: string,
) {
  if (person.userId) throw new LinkRefused("used");
  const [user] = await tx
    .insert(users)
    .values({ name: person.name, email: person.email! })
    .onConflictDoNothing({ target: users.email })
    .returning({ id: users.id });
  if (!user) throw new LinkRefused("email_taken");
  await tx.insert(accounts).values({
    userId: user.id,
    accountId: user.id,
    providerId: "credential",
    password,
  });
  await tx
    .update(memberships)
    .set({ userId: user.id })
    .where(
      and(eq(memberships.tenantId, tenantId), eq(memberships.id, person.id)),
    );
}

async function replacePassword(
  scope: TenantScope,
  person: Person,
  link: typeof accessLinks.$inferSelect,
  password: string,
) {
  const { tx } = scope;
  if (!person.userId) throw new LinkRefused("cancelled");
  // Checked again here: the person may have become a Director since the link was made.
  const madeByPerson = link.createdByMembershipId !== null;
  if (madeByPerson && (await rolesOf(scope, person.id)).includes("director"))
    throw new LinkRefused("cancelled");
  await tx
    .update(accounts)
    .set({ password })
    .where(
      and(
        eq(accounts.userId, person.userId),
        eq(accounts.providerId, "credential"),
      ),
    );
  await tx.delete(sessions).where(eq(sessions.userId, person.userId));
}

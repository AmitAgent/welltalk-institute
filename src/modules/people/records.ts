import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";
import type { TenantScope } from "@/db";
import {
  accessLinks,
  membershipRoles,
  memberships,
  ROLES,
  sessions,
  type Role,
} from "@/db/schema";
import { InputError } from "@/lib/input-error";
import { AccessError, type Access } from "@/modules/access";
import { needsOf, type Need } from "@/modules/access/readiness";
import { writeAudit } from "@/modules/audit";
import { emailSchema } from "@/modules/identity/password-rules";

/** What the services for people share. The caller has checked permission. */

/** `active` has a login. The rest cannot sign in, each for a different reason. */
export type PersonStatus =
  "active" | "invited" | "invitation_expired" | "no_login" | "removed";

export type Person = {
  id: string;
  name: string;
  email: string | null;
  roles: Role[];
  status: PersonStatus;
  /** Set while a student may not be invited or sign in, even when they have a login. */
  needs: Need | null;
};

export async function loadPeople(
  { tenantId, tx }: TenantScope,
  id?: string,
): Promise<Person[]> {
  const people = await tx
    .select()
    .from(memberships)
    .where(
      and(
        eq(memberships.tenantId, tenantId),
        id ? eq(memberships.id, id) : undefined,
      ),
    )
    .orderBy(asc(memberships.name), asc(memberships.id));
  if (people.length === 0) return [];
  const ids = people.map((person) => person.id);
  const roles = await tx
    .select()
    .from(membershipRoles)
    .where(
      and(
        eq(membershipRoles.tenantId, tenantId),
        inArray(membershipRoles.membershipId, ids),
      ),
    );
  const invitations = await tx
    .select()
    .from(accessLinks)
    .where(
      and(
        eq(accessLinks.tenantId, tenantId),
        inArray(accessLinks.membershipId, ids),
        eq(accessLinks.purpose, "invitation"),
        isNull(accessLinks.usedAt),
        isNull(accessLinks.revokedAt),
      ),
    );
  const needs = await needsOf({ tenantId, tx }, ids);
  return people.map((person) => {
    const expiresAt = invitations.find(
      (link) => link.membershipId === person.id,
    )?.expiresAt;
    let status: PersonStatus = "no_login";
    if (person.endedAt) status = "removed";
    else if (person.userId) status = "active";
    else if (expiresAt)
      status = expiresAt > new Date() ? "invited" : "invitation_expired";
    return {
      id: person.id,
      name: person.name,
      email: person.email,
      roles: ROLES.filter((role) =>
        roles.some((r) => r.membershipId === person.id && r.role === role),
      ),
      status,
      needs: needs.get(person.id) ?? null,
    };
  });
}

export const record = (
  scope: TenantScope,
  access: Access,
  action: string,
  id: string,
  changedFields: string[] = [],
  requestId?: string,
) =>
  writeAudit(scope, {
    actorMembershipId: access.membershipId,
    action,
    resourceType: "person",
    resourceId: id,
    changedFields,
    requestId,
  });

/**
 * Locks both records in a fixed order, then checks that the Director still has access. Two Directors removing each
 * other at the same moment therefore cannot both succeed.
 */
export async function lockPerson(
  scope: TenantScope,
  access: Access,
  id: string,
  { withDirectors = false } = {},
) {
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
  const directorIds = scope.tx
    .select({ id: membershipRoles.membershipId })
    .from(membershipRoles)
    .where(
      and(
        eq(membershipRoles.tenantId, scope.tenantId),
        eq(membershipRoles.role, "director"),
      ),
    );
  const rows = await scope.tx
    .select()
    .from(memberships)
    .where(
      and(
        eq(memberships.tenantId, scope.tenantId),
        or(
          inArray(memberships.id, [access.membershipId, id]),
          withDirectors ? inArray(memberships.id, directorIds) : undefined,
        ),
      ),
    )
    .orderBy(asc(memberships.id))
    .for("update");
  const actor = rows.find((row) => row.id === access.membershipId);
  if (!actor || actor.endedAt) throw new AccessError("forbidden");
  const person = rows.find((row) => row.id === id);
  if (!person) throw new AccessError("not_found");
  return person;
}

export const EMAIL_USED = new InputError(
  "email",
  "This email is already in use for another person.",
);
export const isDuplicate = (error: unknown) =>
  (error as { cause?: { code?: string } }).cause?.code === "23505";

/**
 * The institute must always keep one Director who can sign in. An invited Director does not count: they may never
 * accept. Call it after the change and with every Director locked: a refusal undoes the whole transaction.
 */
export async function requireDirectorLeft(scope: TenantScope) {
  const left = (await loadPeople(scope)).some(
    (person) =>
      person.status === "active" &&
      !person.needs &&
      person.roles.includes("director"),
  );
  if (!left)
    throw new InputError(
      "form",
      "This is the only Director who can sign in. Add another Director first.",
    );
}

export async function endSessions(
  { tx }: TenantScope,
  { userId }: { userId: string | null },
) {
  if (userId) await tx.delete(sessions).where(eq(sessions.userId, userId));
}

export const revokeLinksFor = ({ tenantId, tx }: TenantScope, id: string) =>
  tx
    .update(accessLinks)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(accessLinks.tenantId, tenantId),
        eq(accessLinks.membershipId, id),
        isNull(accessLinks.usedAt),
        isNull(accessLinks.revokedAt),
      ),
    );

export const personFields = {
  name: z
    .string()
    .trim()
    .min(1, "Enter the person's name.")
    .max(120, "Use at most 120 characters."),
  email: emailSchema,
  roles: z
    .array(z.enum(ROLES))
    .min(1, "Choose at least one role.")
    .transform((roles) => ROLES.filter((role) => roles.includes(role))),
};

const NEED_TEXT: Record<Need, string> = {
  birth_date: "Record the student's date of birth first.",
  consent: "This student is under 18. Record a parent's consent first.",
};
export async function requireReady(scope: TenantScope, id: string) {
  const need = (await needsOf(scope, [id])).get(id);
  if (need) throw new InputError("form", NEED_TEXT[need]);
}

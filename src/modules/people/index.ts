import { and, asc, eq, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  accessLinks,
  membershipRoles,
  memberships,
  ROLES,
  sessions,
  type Role,
} from "@/db/schema";
import {
  AccessError,
  can,
  requirePermission,
  type Access,
} from "@/modules/access";
import { writeAudit } from "@/modules/audit";
import { createLink, type NewLink } from "@/modules/identity/links";
import { emailSchema } from "@/modules/identity/password-rules";

/** `active` has a login. The rest cannot sign in, each for a different reason. */
export type PersonStatus =
  "active" | "invited" | "invitation_expired" | "no_login" | "removed";

export type Person = {
  id: string;
  name: string;
  email: string | null;
  roles: Role[];
  status: PersonStatus;
};

/** A problem the person can fix, in words they can read. */
export class PeopleError extends Error {
  constructor(
    readonly field: "email" | "form",
    message: string,
  ) {
    super(message);
  }
}

async function loadPeople(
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
    };
  });
}

export async function listPeople(access: Access): Promise<Person[]> {
  requirePermission(access, "people.read");
  return getDatabase().withTenant(access.tenantId, (scope) =>
    loadPeople(scope),
  );
}

/** Someone who may not read it gets the same answer as for a record that does not exist. */
export async function readPerson(access: Access, id: string): Promise<Person> {
  if (!can(access, "people.read")) throw new AccessError("not_found");
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
  const [person] = await getDatabase().withTenant(access.tenantId, (scope) =>
    loadPeople(scope, id),
  );
  if (!person) throw new AccessError("not_found");
  return person;
}

const createSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Enter the person's name.")
      .max(120, "Use at most 120 characters."),
    email: z.union([z.literal("").transform(() => null), emailSchema]),
    roles: z.array(z.enum(ROLES)).min(1, "Choose at least one role."),
  })
  .refine((p) => p.email || !p.roles.includes("director"), {
    path: ["email"],
    message: "A Director needs an email to sign in.",
  });

const EMAIL_USED = new PeopleError(
  "email",
  "Someone in People already uses this email.",
);
const isDuplicate = (error: unknown) =>
  (error as { cause?: { code?: string } }).cause?.code === "23505";

/** With an email, the invitation is made at once. Without one, the person has a record and no login. */
export async function createPerson(
  access: Access,
  input: { name: string; email: string; roles: string[] },
): Promise<{ id: string; link: NewLink | null }> {
  requirePermission(access, "people.create");
  const { name, email, roles } = createSchema.parse(input);
  try {
    return await getDatabase().withTenant(access.tenantId, async (scope) => {
      const { tenantId, tx } = scope;
      const [person] = await tx
        .insert(memberships)
        .values({ tenantId, name, email })
        .returning({ id: memberships.id });
      const id = person!.id;
      await tx.insert(membershipRoles).values(
        [...new Set(roles)].map((role) => ({
          tenantId,
          membershipId: id,
          role,
        })),
      );
      await record(scope, access, "person.created", id, [
        "name",
        "roles",
        ...(email ? ["email"] : []),
      ]);
      return { id, link: email ? await invite(scope, access, id) : null };
    });
  } catch (error) {
    throw isDuplicate(error) ? EMAIL_USED : error;
  }
}

const record = (
  scope: TenantScope,
  access: Access,
  action: string,
  id: string,
  changedFields: string[] = [],
) =>
  writeAudit(scope, {
    actorMembershipId: access.membershipId,
    action,
    resourceType: "person",
    resourceId: id,
    changedFields,
  });

async function invite(scope: TenantScope, access: Access, id: string) {
  requirePermission(access, "people.invite");
  const link = await createLink(scope, {
    membershipId: id,
    purpose: "invitation",
    createdByMembershipId: access.membershipId,
  });
  await record(scope, access, "invitation.created", id);
  return link;
}

/**
 * Locks both records in a fixed order, then checks that the Director still has access. Two Directors removing each
 * other at the same moment therefore cannot both succeed.
 */
async function lockPerson(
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

/** A new invitation cancels the earlier one. `email` is used only when the record has none. */
export async function createInvitation(
  access: Access,
  id: string,
  email?: string,
): Promise<NewLink> {
  requirePermission(access, "people.invite");
  try {
    return await getDatabase().withTenant(access.tenantId, async (scope) => {
      const person = await lockPerson(scope, access, id);
      if (person.endedAt)
        throw new PeopleError("form", "Give this person access again first.");
      if (person.userId)
        throw new PeopleError(
          "form",
          "This person already has a login. An invitation cannot change it.",
        );
      if (!person.email) {
        const parsed = emailSchema.safeParse(email ?? "");
        if (!parsed.success)
          throw new PeopleError("email", parsed.error.issues[0]!.message);
        await scope.tx
          .update(memberships)
          .set({ email: parsed.data })
          .where(
            and(
              eq(memberships.tenantId, scope.tenantId),
              eq(memberships.id, id),
            ),
          );
        await record(scope, access, "person.changed", id, ["email"]);
      }
      return invite(scope, access, id);
    });
  } catch (error) {
    throw isDuplicate(error) ? EMAIL_USED : error;
  }
}

/** Never for a Director: one Director must not be able to take over another's login. */
export async function createResetLink(
  access: Access,
  id: string,
): Promise<NewLink> {
  requirePermission(access, "people.reset_password");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const person = await lockPerson(scope, access, id);
    const [current] = await loadPeople(scope, id);
    if (current!.roles.includes("director"))
      throw new PeopleError(
        "form",
        "A Director's password can only be reset on the server.",
      );
    if (!person.userId || person.endedAt)
      throw new PeopleError("form", "This person has no working login.");
    const link = await createLink(scope, {
      membershipId: id,
      purpose: "password_reset",
      createdByMembershipId: access.membershipId,
    });
    await record(scope, access, "password_reset.link_created", id);
    return link;
  });
}

/**
 * The institute must always keep one Director who can sign in. An invited Director does not count: they may never
 * accept. The caller has locked every Director's record, so nobody can remove the other one meanwhile.
 */
async function requireAnotherDirector(
  scope: TenantScope,
  person: { id: string },
) {
  const active = (await loadPeople(scope)).filter(
    (p) => p.status === "active" && p.roles.includes("director"),
  );
  if (active.length === 1 && active[0]!.id === person.id)
    throw new PeopleError(
      "form",
      "This is the only Director who can sign in. Add another Director first.",
    );
}

/** Ends access, every session and every open link in one transaction. The record and its history stay. */
export async function removeAccess(access: Access, id: string) {
  requirePermission(access, "people.change_access");
  if (id === access.membershipId)
    throw new PeopleError(
      "form",
      "You cannot remove your own access. Another Director can do it.",
    );
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const { tenantId, tx } = scope;
    const person = await lockPerson(scope, access, id, { withDirectors: true });
    if (person.endedAt) return;
    await requireAnotherDirector(scope, person);
    const now = new Date();
    await tx
      .update(memberships)
      .set({ endedAt: now })
      .where(and(eq(memberships.tenantId, tenantId), eq(memberships.id, id)));
    // Links made for this person, and links this person made for others.
    await tx
      .update(accessLinks)
      .set({ revokedAt: now })
      .where(
        and(
          eq(accessLinks.tenantId, tenantId),
          or(
            eq(accessLinks.membershipId, id),
            eq(accessLinks.createdByMembershipId, id),
          ),
          isNull(accessLinks.usedAt),
          isNull(accessLinks.revokedAt),
        ),
      );
    if (person.userId)
      await tx.delete(sessions).where(eq(sessions.userId, person.userId));
    await record(scope, access, "access.removed", id, ["ended_at"]);
  });
}

/** The person signs in again with the password they had. */
export async function restoreAccess(access: Access, id: string) {
  requirePermission(access, "people.change_access");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const person = await lockPerson(scope, access, id);
    if (!person.endedAt) return;
    await scope.tx
      .update(memberships)
      .set({ endedAt: null })
      .where(
        and(eq(memberships.tenantId, scope.tenantId), eq(memberships.id, id)),
      );
    // A session that opened while access was being removed must not come back to life.
    if (person.userId)
      await scope.tx.delete(sessions).where(eq(sessions.userId, person.userId));
    await record(scope, access, "access.restored", id, ["ended_at"]);
  });
}

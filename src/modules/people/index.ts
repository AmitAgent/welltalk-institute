import { and, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import { accessLinks, membershipRoles, memberships } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import { today } from "@/lib/today";
import {
  AccessError,
  can,
  requirePermission,
  type Access,
} from "@/modules/access";
import { needsOf, type Need } from "@/modules/access/readiness";
import { rolesOf } from "@/modules/access/roles";
import { createLink, type NewLink } from "@/modules/identity/links";
import {
  changedDetails,
  loadDetails,
  personSchema,
  saveDetails,
  type PersonInput,
  type StudentDetails,
} from "./details";
import {
  EMAIL_USED,
  endSessions,
  isDuplicate,
  loadPeople,
  lockPerson,
  record,
  requireDirectorLeft,
  requireReady,
  type Person,
} from "./records";

export {
  listConsents,
  recordConsent,
  withdrawConsent,
  type ConsentEvent,
  type ConsentInput,
} from "./consent";
export { editPerson } from "./edit";
export {
  checkImport,
  importStudents,
  type ImportCheck,
  type ImportRow,
} from "./import";
export type { PersonInput, StudentDetails } from "./details";
export type { Person, PersonStatus } from "./records";

export async function listPeople(access: Access): Promise<Person[]> {
  requirePermission(access, "people.read");
  return getDatabase().withTenant(access.tenantId, (scope) =>
    loadPeople(scope),
  );
}

/** Someone who may not read it gets the same answer as for a record that does not exist. */
export async function readPerson(
  access: Access,
  id: string,
): Promise<Person & { student: StudentDetails | null }> {
  if (!can(access, "people.read")) throw new AccessError("not_found");
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const [person] = await loadPeople(scope, id);
    if (!person) throw new AccessError("not_found");
    const student = person.roles.includes("student")
      ? await loadDetails(scope, id)
      : null;
    return { ...person, student };
  });
}

/** The invitation is made at once, unless something about a student must be recorded first. */
export async function createPerson(
  access: Access,
  input: PersonInput,
): Promise<{ id: string; link: NewLink | null; needs: Need | null }> {
  requirePermission(access, "people.create");
  const { name, email, roles, student } = personSchema(today()).parse(input);
  try {
    return await getDatabase().withTenant(access.tenantId, async (scope) => {
      const { tenantId, tx } = scope;
      const [person] = await tx
        .insert(memberships)
        .values({ tenantId, name, email })
        .returning({ id: memberships.id });
      const id = person!.id;
      await tx
        .insert(membershipRoles)
        .values(roles.map((role) => ({ tenantId, membershipId: id, role })));
      if (student) await saveDetails(scope, id, student);
      await record(scope, access, "person.created", id, [
        "name",
        "email",
        "roles",
        ...(student ? changedDetails(null, student) : []),
      ]);
      const needs = (await needsOf(scope, [id])).get(id) ?? null;
      return {
        id,
        needs,
        link: needs ? null : await invite(scope, access, id),
      };
    });
  } catch (error) {
    throw isDuplicate(error) ? EMAIL_USED : error;
  }
}

async function invite(scope: TenantScope, access: Access, id: string) {
  requirePermission(access, "people.invite");
  await requireReady(scope, id);
  const link = await createLink(scope, {
    membershipId: id,
    purpose: "invitation",
    createdByMembershipId: access.membershipId,
  });
  await record(scope, access, "invitation.created", id);
  return link;
}

/** A new invitation cancels the earlier one. */
export async function createInvitation(
  access: Access,
  id: string,
): Promise<NewLink> {
  requirePermission(access, "people.invite");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const person = await lockPerson(scope, access, id);
    if (person.endedAt)
      throw new InputError("form", "Give this person access again first.");
    if (person.userId)
      throw new InputError(
        "form",
        "This person already has a login. An invitation cannot change it.",
      );
    if (!person.email)
      throw new InputError("form", "Add their email first, under Edit.");
    return invite(scope, access, id);
  });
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
      throw new InputError(
        "form",
        "A Director's password can only be reset on the server.",
      );
    if (!person.userId || person.endedAt)
      throw new InputError("form", "This person has no working login.");
    await requireReady(scope, id);
    const link = await createLink(scope, {
      membershipId: id,
      purpose: "password_reset",
      createdByMembershipId: access.membershipId,
    });
    await record(scope, access, "password_reset.link_created", id);
    return link;
  });
}

/** Ends access, every session and every open link in one transaction. The record and its history stay. */
export async function removeAccess(access: Access, id: string) {
  requirePermission(access, "people.change_access");
  if (id === access.membershipId)
    throw new InputError(
      "form",
      "You cannot remove your own access. Another Director can do it.",
    );
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const { tenantId, tx } = scope;
    const person = await lockPerson(scope, access, id, { withDirectors: true });
    if (person.endedAt) return;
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
    await endSessions(scope, person);
    if ((await rolesOf(scope, id)).includes("director"))
      await requireDirectorLeft(scope);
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
    await endSessions(scope, person);
    await record(scope, access, "access.restored", id, ["ended_at"]);
  });
}

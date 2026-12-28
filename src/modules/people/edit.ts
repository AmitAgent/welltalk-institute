import { and, eq, or } from "drizzle-orm";
import { getDatabase, type TenantScope } from "@/db";
import { membershipRoles, memberships, users, type Role } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import { today } from "@/lib/today";
import { requirePermission, type Access } from "@/modules/access";
import { needsOf } from "@/modules/access/readiness";
import { rolesOf } from "@/modules/access/roles";
import { loadPlaces } from "@/modules/batches/places";
import {
  changedDetails,
  loadDetails,
  personSchema,
  saveDetails,
  type PersonInput,
} from "./details";
import {
  EMAIL_USED,
  endSessions,
  isDuplicate,
  lockPerson,
  record,
  requireDirectorLeft,
  revokeLinksFor,
} from "./records";

/** Someone who still has a place in a batch as a teacher or student cannot lose that role: the batch would keep them. */
async function refuseLosingBatches(
  scope: TenantScope,
  id: string,
  lost: Role[],
) {
  for (const kind of ["teacher", "student"] as const) {
    if (!lost.includes(kind)) continue;
    const open = (
      await loadPlaces(scope, kind, (t) => eq(t.membershipId, id))
    ).find((place) => place.when !== "before");
    if (open)
      throw new InputError(
        "roles",
        `They are a ${kind} in ${open.batchName}. End that first.`,
      );
  }
}

/**
 * A new email becomes the one they sign in with. It ends their sessions and cancels their open links, which were made
 * for the old address. Becoming or ceasing to be a Director also ends sessions, because those last a different time.
 */
export async function editPerson(
  access: Access,
  id: string,
  input: PersonInput,
) {
  requirePermission(access, "people.edit");
  const { name, email, roles, student } = personSchema(today()).parse(input);
  try {
    await getDatabase().withTenant(access.tenantId, async (scope) => {
      const { tenantId, tx } = scope;
      const person = await lockPerson(scope, access, id, {
        withDirectors: true,
      });
      const self = person.id === access.membershipId;
      const before = await rolesOf(scope, id);
      const lost = before.filter((role) => !roles.includes(role));
      const gained = roles.filter((role) => !before.includes(role));
      const newEmail = email !== person.email;

      if (newEmail && before.includes("director") && person.userId && !self)
        throw new InputError(
          "email",
          "Only this Director can change the email they sign in with.",
        );
      if (self && lost.includes("director"))
        throw new InputError(
          "roles",
          "You cannot take away your own Director role. Another Director can do it.",
        );
      await refuseLosingBatches(scope, id, lost);

      const changed = [
        ...(name === person.name ? [] : ["name"]),
        ...(newEmail ? ["email"] : []),
        ...(lost.length + gained.length > 0 ? ["roles"] : []),
        ...(student
          ? changedDetails(await loadDetails(scope, id), student)
          : []),
      ];
      if (changed.length === 0) return;

      await tx
        .update(memberships)
        .set({ name, email })
        .where(and(eq(memberships.tenantId, tenantId), eq(memberships.id, id)));
      if (person.userId)
        await tx
          .update(users)
          .set({ name, email })
          .where(eq(users.id, person.userId));
      if (lost.length > 0)
        await tx
          .delete(membershipRoles)
          .where(
            and(
              eq(membershipRoles.tenantId, tenantId),
              eq(membershipRoles.membershipId, id),
              or(...lost.map((role) => eq(membershipRoles.role, role))),
            ),
          );
      if (gained.length > 0)
        await tx
          .insert(membershipRoles)
          .values(gained.map((role) => ({ tenantId, membershipId: id, role })));

      if (student) await saveDetails(scope, id, student);

      if (before.includes("director")) await requireDirectorLeft(scope);
      // A corrected date of birth, or becoming a student, can mean that something is missing now.
      const needs = (await needsOf(scope, [id])).size > 0;
      if (newEmail || needs) await revokeLinksFor(scope, id);
      if (newEmail || needs || [...lost, ...gained].includes("director"))
        await endSessions(scope, person);
      await record(scope, access, "person.changed", id, changed);
    });
  } catch (error) {
    throw isDuplicate(error) ? EMAIL_USED : error;
  }
}

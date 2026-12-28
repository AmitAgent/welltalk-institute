import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import type { TenantScope } from "@/db";
import {
  guardianConsents,
  membershipRoles,
  memberships,
  studentProfiles,
  type Role,
} from "@/db/schema";
import { isUnder18 } from "@/lib/dates";
import { today } from "@/lib/today";
import { rolesOf } from "./roles";

/** What must be recorded before a student may be invited or sign in. */
export type Need = "birth_date" | "consent";

/**
 * The one place that decides it. Read fresh every time, so a correction, a withdrawal or an 18th birthday counts from
 * the next request. It holds for anyone who is a student, whatever else they are.
 */
export async function needsOf(
  { tenantId, tx }: TenantScope,
  ids: string[],
): Promise<Map<string, Need>> {
  if (ids.length === 0) return new Map();
  const students = await tx
    .select({
      id: membershipRoles.membershipId,
      dateOfBirth: studentProfiles.dateOfBirth,
    })
    .from(membershipRoles)
    .leftJoin(
      studentProfiles,
      and(
        eq(studentProfiles.tenantId, membershipRoles.tenantId),
        eq(studentProfiles.membershipId, membershipRoles.membershipId),
      ),
    )
    .where(
      and(
        eq(membershipRoles.tenantId, tenantId),
        eq(membershipRoles.role, "student"),
        inArray(membershipRoles.membershipId, ids),
      ),
    );
  const needs = new Map<string, Need>();
  const day = today();
  for (const { id, dateOfBirth } of students) {
    if (!dateOfBirth) needs.set(id, "birth_date");
    else if (isUnder18(dateOfBirth, day)) needs.set(id, "consent");
  }
  const minors = [...needs].filter(([, need]) => need === "consent");
  if (minors.length === 0) return needs;
  const latest = await tx
    .selectDistinctOn([guardianConsents.membershipId], {
      id: guardianConsents.membershipId,
      event: guardianConsents.event,
    })
    .from(guardianConsents)
    .where(
      and(
        eq(guardianConsents.tenantId, tenantId),
        inArray(
          guardianConsents.membershipId,
          minors.map(([id]) => id),
        ),
      ),
    )
    .orderBy(guardianConsents.membershipId, desc(guardianConsents.sequence));
  for (const { id, event } of latest) if (event === "given") needs.delete(id);
  return needs;
}

/** True only when each of these people has a recorded date of birth and is 18 or older today. */
export async function allAdults(
  { tenantId, tx }: TenantScope,
  ids: string[],
): Promise<boolean> {
  const born = await tx
    .select({ day: studentProfiles.dateOfBirth })
    .from(studentProfiles)
    .where(
      and(
        eq(studentProfiles.tenantId, tenantId),
        inArray(studentProfiles.membershipId, ids),
      ),
    );
  return (
    born.length === new Set(ids).size &&
    born.every(({ day }) => !!day && !isUnder18(day, today()))
  );
}

export type Member =
  | { ok: true; id: string; name: string; roles: Role[] }
  | { ok: false; why: "access_ended" | "not_ready" };

/** Whether this login may be used in this institute now. Every session and every request asks here. */
export async function memberFor(
  scope: TenantScope,
  userId: string,
): Promise<Member> {
  const [person] = await scope.tx
    .select({ id: memberships.id, name: memberships.name })
    .from(memberships)
    .where(
      and(
        eq(memberships.tenantId, scope.tenantId),
        eq(memberships.userId, userId),
        isNull(memberships.endedAt),
      ),
    );
  if (!person) return { ok: false, why: "access_ended" };
  if ((await needsOf(scope, [person.id])).size > 0)
    return { ok: false, why: "not_ready" };
  return { ok: true, ...person, roles: await rolesOf(scope, person.id) };
}

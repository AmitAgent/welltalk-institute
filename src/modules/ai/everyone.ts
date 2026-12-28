import { and, eq } from "drizzle-orm";
import type { TenantScope } from "@/db";
import { membershipRoles, memberships } from "@/db/schema";
import type { Private } from "./redact";

/** The names of everyone at the institute, for texts that may mention anyone. */
export async function namesOfEveryone({
  tenantId,
  tx,
}: TenantScope): Promise<Omit<Private, "places">> {
  const people = await tx
    .select({ name: memberships.name, role: membershipRoles.role })
    .from(memberships)
    .innerJoin(
      membershipRoles,
      and(
        eq(membershipRoles.tenantId, memberships.tenantId),
        eq(membershipRoles.membershipId, memberships.id),
      ),
    )
    .where(eq(memberships.tenantId, tenantId));
  const named = (student: boolean) =>
    people
      .filter((person) => (person.role === "student") === student)
      .map((person) => person.name);
  return { students: named(true), teachers: named(false) };
}

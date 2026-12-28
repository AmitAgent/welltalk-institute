import { and, eq } from "drizzle-orm";
import type { TenantScope } from "@/db";
import { membershipRoles, ROLES } from "@/db/schema";

export async function rolesOf({ tenantId, tx }: TenantScope, id: string) {
  const rows = await tx
    .select({ role: membershipRoles.role })
    .from(membershipRoles)
    .where(
      and(
        eq(membershipRoles.tenantId, tenantId),
        eq(membershipRoles.membershipId, id),
      ),
    );
  return ROLES.filter((role) => rows.some((row) => row.role === role));
}

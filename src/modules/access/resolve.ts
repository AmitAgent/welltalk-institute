import { and, eq, isNull } from "drizzle-orm";
import { getDatabase } from "@/db";
import { memberships } from "@/db/schema";
import { getEnv } from "@/lib/env";
import { callAuth } from "@/modules/identity/auth";
import { buildAccess, type Access } from "./index";
import { rolesOf } from "./roles";

/** Null without a live session or without an active membership in this server's institute. */
export async function resolveAccess(request: Headers): Promise<Access | null> {
  const session = await callAuth((api) => api.getSession({ headers: request }));
  if (!session) return null;
  const { user } = session;
  return getDatabase().withTenant(getEnv().INSTITUTE_ID, async (scope) => {
    const [person] = await scope.tx
      .select({ id: memberships.id, name: memberships.name })
      .from(memberships)
      .where(
        and(
          eq(memberships.tenantId, scope.tenantId),
          eq(memberships.userId, user.id),
          isNull(memberships.endedAt),
        ),
      );
    if (!person) return null;
    return buildAccess({
      tenantId: scope.tenantId,
      userId: user.id,
      membershipId: person.id,
      name: person.name,
      email: user.email,
      roles: await rolesOf(scope, person.id),
      twoFactorEnabled: user.twoFactorEnabled === true,
    });
  });
}

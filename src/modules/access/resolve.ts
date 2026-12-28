import { getDatabase } from "@/db";
import { getEnv } from "@/lib/env";
import { callAuth } from "@/modules/identity/auth";
import { buildAccess, type Access } from "./index";
import { memberFor } from "./readiness";

/** Null without a live session or for someone who may not sign in to this institute now. */
export async function resolveAccess(request: Headers): Promise<Access | null> {
  const session = await callAuth((api) => api.getSession({ headers: request }));
  if (!session) return null;
  const { user } = session;
  return getDatabase().withTenant(getEnv().INSTITUTE_ID, async (scope) => {
    const member = await memberFor(scope, user.id);
    if (!member.ok) return null;
    return buildAccess({
      tenantId: scope.tenantId,
      userId: user.id,
      membershipId: member.id,
      name: member.name,
      email: user.email,
      roles: member.roles,
      twoFactorEnabled: user.twoFactorEnabled === true,
    });
  });
}

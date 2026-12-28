import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import type { AppDatabase } from "@/db/database";
import {
  membershipRoles,
  memberships,
  sessions,
  tenants,
  twoFactors,
  users,
} from "@/db/schema";
import type { TenantScope } from "@/db";
import { writeAudit } from "@/modules/audit";
import { createLink, type NewLink } from "./links";
import { emailSchema } from "./password-rules";

/** For scripts run on the server by whoever looks after it. Nothing in the app calls these. */

export class ScriptRefused extends Error {}

const activeDirectors = ({ tenantId, tx }: TenantScope) =>
  tx
    .select({
      id: memberships.id,
      userId: memberships.userId,
      email: memberships.email,
    })
    .from(memberships)
    .innerJoin(
      membershipRoles,
      and(
        eq(membershipRoles.tenantId, memberships.tenantId),
        eq(membershipRoles.membershipId, memberships.id),
        eq(membershipRoles.role, "director"),
      ),
    )
    .where(and(eq(memberships.tenantId, tenantId), isNull(memberships.endedAt)))
    .for("update", { of: memberships });

/** No password is made or accepted: the Director chooses one through the invitation. Needs the owner role. */
export async function createFirstDirector(
  database: AppDatabase,
  tenantId: string,
  input: { name: string; email: string; instituteName?: string },
): Promise<NewLink> {
  const name = z.string().trim().min(1).max(120).parse(input.name);
  const email = emailSchema.parse(input.email);
  return database.withTenant(tenantId, async (scope) => {
    const { tx } = scope;
    const [institute] = await tx.select().from(tenants);
    if (!institute) {
      if (!input.instituteName?.trim())
        throw new ScriptRefused(
          'This institute does not exist yet. Add --institute "Its name".',
        );
      await tx.insert(tenants).values({
        id: tenantId,
        slug: tenantId,
        name: input.instituteName.trim(),
      });
      await writeAudit(scope, {
        actorMembershipId: null,
        action: "institute.created",
        resourceType: "institute",
        resourceId: tenantId,
      });
    }

    const directors = await activeDirectors(scope);
    if (directors.some((d) => d.userId))
      throw new ScriptRefused(
        "This institute already has a Director. They can invite others in People, or use npm run director:recover.",
      );
    // Nobody has signed in yet: the same email gets a new link, and a mistyped one is closed.
    for (const other of directors.filter((d) => d.email !== email))
      await tx
        .update(memberships)
        .set({ endedAt: new Date() })
        .where(eq(memberships.id, other.id));

    let id = directors.find((d) => d.email === email)?.id;
    if (!id) {
      const [person] = await tx
        .insert(memberships)
        .values({ tenantId, name, email })
        .onConflictDoNothing()
        .returning({ id: memberships.id });
      if (!person)
        throw new ScriptRefused(
          "Someone in this institute already uses that email.",
        );
      id = person.id;
      await tx
        .insert(membershipRoles)
        .values({ tenantId, membershipId: id, role: "director" });
      await writeAudit(scope, {
        actorMembershipId: null,
        action: "person.created",
        resourceType: "person",
        resourceId: id,
      });
    }
    const link = await createLink(scope, {
      membershipId: id,
      purpose: "invitation",
      createdByMembershipId: null,
    });
    await writeAudit(scope, {
      actorMembershipId: null,
      action: "invitation.created",
      resourceType: "person",
      resourceId: id,
    });
    return link;
  });
}

/** Lost phone and backup codes, or a forgotten password. Ends the Director's sessions either way. */
export async function recoverDirector(
  database: AppDatabase,
  tenantId: string,
  input: { email: string; twoFactor: boolean; password: boolean },
): Promise<NewLink | null> {
  const email = emailSchema.parse(input.email);
  return database.withTenant(tenantId, async (scope) => {
    const { tx } = scope;
    const director = (await activeDirectors(scope)).find(
      (d) => d.email === email,
    );
    if (!director?.userId)
      throw new ScriptRefused("No Director with a login uses that email.");
    const audit = (action: string) =>
      writeAudit(scope, {
        actorMembershipId: null,
        action,
        resourceType: "person",
        resourceId: director.id,
      });
    await tx.delete(sessions).where(eq(sessions.userId, director.userId));
    if (input.twoFactor) {
      await tx.delete(twoFactors).where(eq(twoFactors.userId, director.userId));
      await tx
        .update(users)
        .set({ twoFactorEnabled: false })
        .where(eq(users.id, director.userId));
      await audit("two_factor.removed_by_script");
    }
    if (!input.password) return null;
    const link = await createLink(scope, {
      membershipId: director.id,
      purpose: "password_reset",
      createdByMembershipId: null,
    });
    await audit("password_reset.link_created");
    return link;
  });
}

import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { createDatabase } from "@/db/database";
import {
  auditLogs,
  membershipRoles,
  memberships,
  tenants,
  users,
} from "@/db/schema";
import { requireSetting } from "../../scripts/lib/env";

export const appUrl = () => requireSetting("TEST_DATABASE_URL");
export const ownerUrl = () => requireSetting("TEST_DATABASE_OWNER_URL");

/** A plain connection with no institute scope. */
export async function connect(url: string) {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

export type Institute = {
  tenantId: string;
  userId: string;
  membershipId: string;
};

/** One institute with a row in every tenant table. */
export async function createInstitute(): Promise<Institute> {
  const [tenantId, userId, membershipId] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
  ];
  const owner = createDatabase(ownerUrl(), 1);
  try {
    await owner.withTenant(tenantId, async ({ tx }) => {
      await tx
        .insert(tenants)
        .values({ id: tenantId, slug: tenantId, name: "Sample institute" });
      await tx.insert(users).values({
        id: userId,
        name: "Sample Person",
        email: `${userId}@example.com`,
      });
      await tx
        .insert(memberships)
        .values({ id: membershipId, tenantId, userId });
      await tx
        .insert(membershipRoles)
        .values({ tenantId, membershipId, role: "teacher" });
      await tx.insert(auditLogs).values({
        tenantId,
        action: "institute.created",
        resourceType: "institute",
        resourceId: tenantId,
      });
    });
  } finally {
    await owner.close();
  }
  return { tenantId, userId, membershipId };
}

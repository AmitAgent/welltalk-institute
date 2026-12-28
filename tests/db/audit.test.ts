import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import { createDatabase, type AppDatabase } from "@/db/database";
import { auditLogs, memberships } from "@/db/schema";
import { writeAudit, type AuditEntry } from "@/modules/audit";
import { appUrl, connect, createInstitute, ownerUrl } from "./world";
import type { Institute } from "./world";

let a: Institute;
let b: Institute;
let database: AppDatabase;
beforeAll(async () => {
  [a, b] = await Promise.all([createInstitute(), createInstitute()]);
  database = createDatabase(appUrl(), 2);
});
afterAll(() => database?.close());

const entry = (): AuditEntry => ({
  actorMembershipId: a.membershipId,
  action: "membership.ended",
  resourceType: "membership",
  resourceId: a.membershipId,
  changedFields: ["ended_at"],
});
const endedEntries = (institute: Institute) =>
  database.withTenant(institute.tenantId, ({ tx }) =>
    tx.select().from(auditLogs).where(eq(auditLogs.action, "membership.ended")),
  );

it("saves nothing when the change it describes fails", async () => {
  await expect(
    database.withTenant(a.tenantId, async (scope) => {
      await writeAudit(scope, entry());
      throw new Error("change failed");
    }),
  ).rejects.toThrow("change failed");
  expect(await endedEntries(a)).toEqual([]);
});

it("saves the change and its record together, visible to that institute only", async () => {
  await database.withTenant(a.tenantId, async (scope) => {
    await scope.tx
      .update(memberships)
      .set({ endedAt: new Date() })
      .where(eq(memberships.id, a.membershipId));
    await writeAudit(scope, entry());
  });
  expect(await endedEntries(a)).toMatchObject([
    { ...entry(), tenantId: a.tenantId },
  ]);
  expect(await endedEntries(b)).toEqual([]);
});

it("refuses an actor from another institute", async () => {
  const error = await database
    .withTenant(a.tenantId, (scope) =>
      writeAudit(scope, { ...entry(), actorMembershipId: b.membershipId }),
    )
    .catch((e: Error) => e);
  expect(error).toMatchObject({ cause: { constraint: "audit_logs_actor_fk" } });
});

it("refuses values where field names belong", async () => {
  await expect(
    database.withTenant(a.tenantId, (scope) =>
      writeAudit(scope, { ...entry(), changedFields: ["Asha Sharma"] }),
    ),
  ).rejects.toThrow();
});

const CHANGES = [
  "update audit_logs set action = 'x.y'",
  "delete from audit_logs",
  "truncate audit_logs",
];
it.each([
  ["the app", appUrl, /permission denied/],
  ["the table owner", ownerUrl, /append-only/],
] as const)("%s cannot change or remove a record", async (_, url, reason) => {
  const client = await connect(url());
  try {
    for (const change of CHANGES) {
      await client.query("begin");
      await client.query("select set_config('app.tenant_id', $1, true)", [
        a.tenantId,
      ]);
      await expect(client.query(change), change).rejects.toThrow(reason);
      await client.query("rollback");
    }
  } finally {
    await client.end();
  }
});

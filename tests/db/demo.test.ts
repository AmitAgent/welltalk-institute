import { afterAll, expect, it } from "vitest";
import { getDatabase } from "@/db";
import { resetDemoDatabase } from "../../scripts/lib/migrations";
import { createInstitute } from "./world";

afterAll(() => getDatabase().close());

it("building the demo again cannot empty another local database", async () => {
  const { tenantId } = await createInstitute();
  const url = process.env.TEST_DATABASE_OWNER_URL!;
  expect(new URL(url).pathname).toBe("/welltalk_test");
  await expect(resetDemoDatabase(url)).rejects.toThrow(/^Refused/);
  const people = await getDatabase().withTenant(tenantId, ({ tx }) =>
    tx.query.memberships.findMany(),
  );
  expect(people.length).toBeGreaterThan(0);
});

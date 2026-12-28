import { createDatabase } from "@/db/database";
import {
  membershipRoles,
  memberships,
  tenants,
  users,
  type Role,
} from "@/db/schema";
import { loadEnvFile, requireSetting } from "./lib/env";
import { assertDisposable } from "./lib/guard";

// Sample data only. Fixed ids make a second run change nothing.
const sampleId = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const PEOPLE: { name: string; roles: Role[] }[] = [
  { name: "Sample Director", roles: ["director", "teacher"] },
  { name: "Sample Teacher 1", roles: ["teacher"] },
  { name: "Sample Student 1", roles: ["student"] },
  { name: "Sample Student 2", roles: ["student"] },
];

loadEnvFile();
const url = requireSetting("DATABASE_OWNER_URL");
assertDisposable(url);
const database = createDatabase(url, 1);
try {
  for (const [index, letter] of ["a", "b"].entries()) {
    const base = (index + 1) * 100;
    const tenantId = sampleId(base);
    await database.withTenant(tenantId, async ({ tx }) => {
      await tx
        .insert(tenants)
        .values({
          id: tenantId,
          slug: `sample-${letter}`,
          name: `Sample institute ${letter.toUpperCase()}`,
        })
        .onConflictDoNothing();
      for (const [offset, person] of PEOPLE.entries()) {
        const id = sampleId(base + offset + 1);
        const email = `${person.name.toLowerCase().replaceAll(" ", "-")}.${letter}@example.com`;
        await tx
          .insert(users)
          .values({ id, name: person.name, email })
          .onConflictDoNothing();
        await tx
          .insert(memberships)
          .values({ id, tenantId, userId: id, name: person.name, email })
          .onConflictDoNothing();
        await tx
          .insert(membershipRoles)
          .values(
            person.roles.map((role) => ({ tenantId, membershipId: id, role })),
          )
          .onConflictDoNothing();
      }
    });
  }
  console.log("Sample institutes A and B are ready.");
} finally {
  await database.close();
}

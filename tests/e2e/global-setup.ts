import { randomUUID } from "node:crypto";
import { createDatabase } from "@/db/database";
import { createFirstDirector } from "@/modules/identity/director-scripts";
import { resetDatabase } from "../../scripts/lib/migrations";
import { ownerUrl, SETTINGS } from "./settings";

/** Rebuilds welltalk_e2e. The Director made here never signs in: tests act in their name to add people. */
export default async function setup() {
  await resetDatabase(ownerUrl());
  const owner = createDatabase(ownerUrl(), 1);
  try {
    await createFirstDirector(owner, SETTINGS.INSTITUTE_ID, {
      name: "Sample Setup Director",
      email: `${randomUUID()}@example.com`,
      instituteName: "Sample institute",
    });
  } finally {
    await owner.close();
  }
}

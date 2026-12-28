import { and, asc, eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  CONSENT_METHODS,
  CONSENT_RELATIONSHIPS,
  guardianConsents,
  memberships,
} from "@/db/schema";
import { isUnder18, type Day } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import { today } from "@/lib/today";
import {
  AccessError,
  can,
  requirePermission,
  type Access,
} from "@/modules/access";
import { rolesOf } from "@/modules/access/roles";
import { CURRENT_WORDING } from "./consent-wording";
import { loadDetails } from "./details";
import {
  endSessions,
  lockPerson,
  record,
  requireDirectorLeft,
  revokeLinksFor,
} from "./records";

export type ConsentEvent = {
  id: string;
  event: "given" | "withdrawn";
  guardianName: string;
  relationship: (typeof CONSENT_RELATIONSHIPS)[number];
  method: (typeof CONSENT_METHODS)[number];
  happenedOn: Day;
  wordingVersion: string;
  recordedBy: string;
  recordedAt: Date;
};

const loadConsents = async (
  { tenantId, tx }: TenantScope,
  id: string,
): Promise<ConsentEvent[]> => {
  const recorder = alias(memberships, "recorder");
  return tx
    .select({
      id: guardianConsents.id,
      event: guardianConsents.event,
      guardianName: guardianConsents.guardianName,
      relationship: guardianConsents.relationship,
      method: guardianConsents.method,
      happenedOn: guardianConsents.happenedOn,
      wordingVersion: guardianConsents.wordingVersion,
      recordedBy: recorder.name,
      recordedAt: guardianConsents.createdAt,
    })
    .from(guardianConsents)
    .innerJoin(
      recorder,
      and(
        eq(recorder.tenantId, guardianConsents.tenantId),
        eq(recorder.id, guardianConsents.recordedByMembershipId),
      ),
    )
    .where(
      and(
        eq(guardianConsents.tenantId, tenantId),
        eq(guardianConsents.membershipId, id),
      ),
    )
    .orderBy(asc(guardianConsents.sequence));
};

/** Every event, oldest first. The last one says whether there is consent now. */
export async function listConsents(
  access: Access,
  id: string,
): Promise<ConsentEvent[]> {
  if (!can(access, "consents.read")) throw new AccessError("not_found");
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
  return getDatabase().withTenant(access.tenantId, (scope) =>
    loadConsents(scope, id),
  );
}

const eventSchema = z.object({
  guardianName: z
    .string()
    .trim()
    .min(1, "Enter the parent's name.")
    .max(120, "Use at most 120 characters."),
  relationship: z.enum(CONSENT_RELATIONSHIPS, "Choose the relationship."),
  method: z.enum(CONSENT_METHODS, "Choose how."),
  happenedOn: z.iso.date("Enter the date."),
});
export type ConsentInput = Record<keyof z.infer<typeof eventSchema>, string>;

/** Adds one event under a lock on the student's record. `after` runs in the same transaction. */
async function addEvent(
  access: Access,
  id: string,
  event: "given" | "withdrawn",
  input: ConsentInput,
  prepare: (
    scope: TenantScope,
    last: ConsentEvent | undefined,
  ) => Promise<string>,
  after?: (
    scope: TenantScope,
    person: { userId: string | null },
  ) => Promise<void>,
) {
  requirePermission(access, "consents.manage");
  const values = eventSchema.parse(input);
  if (values.happenedOn > today())
    throw new InputError("happenedOn", "This date is in the future.");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const person = await lockPerson(scope, access, id, { withDirectors: true });
    const events = await loadConsents(scope, id);
    const wordingVersion = await prepare(scope, events.at(-1));
    await scope.tx.insert(guardianConsents).values({
      ...values,
      tenantId: scope.tenantId,
      membershipId: id,
      sequence: events.length + 1,
      event,
      wordingVersion,
      recordedByMembershipId: access.membershipId,
    });
    await record(scope, access, `consent.${event}`, id);
    await after?.(scope, person);
  });
}

/** `wordingVersion` is the one the Director had on the screen. */
export async function recordConsent(
  access: Access,
  id: string,
  { wordingVersion, ...input }: ConsentInput & { wordingVersion: string },
) {
  await addEvent(access, id, "given", input, async (scope, last) => {
    const born = (await loadDetails(scope, id))?.dateOfBirth;
    if (!(await rolesOf(scope, id)).includes("student") || !born)
      throw new InputError("form", "Record the student's date of birth first.");
    if (!isUnder18(born, today()))
      throw new InputError(
        "form",
        "This student is 18 or older. No parent's consent is needed.",
      );
    if (input.happenedOn < born)
      throw new InputError("happenedOn", "This is before the student's birth.");
    if (last?.event === "given")
      throw new InputError("form", "Consent is already recorded.");
    if (wordingVersion !== CURRENT_WORDING)
      throw new InputError(
        "form",
        "The wording has changed. Open this page again and read the new one.",
      );
    return CURRENT_WORDING;
  });
}

/** Signs the student out everywhere, in the same step. */
export async function withdrawConsent(
  access: Access,
  id: string,
  input: ConsentInput,
) {
  await addEvent(
    access,
    id,
    "withdrawn",
    input,
    async (_, last) => {
      if (last?.event !== "given")
        throw new InputError("form", "There is no consent to withdraw.");
      if (input.happenedOn < last.happenedOn)
        throw new InputError("happenedOn", "This is before consent was given.");
      return last.wordingVersion;
    },
    async (scope, person) => {
      await endSessions(scope, person);
      await revokeLinksFor(scope, id);
      if ((await rolesOf(scope, id)).includes("director"))
        await requireDirectorLeft(scope);
    },
  );
}

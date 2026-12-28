import { and, asc, eq, isNull, type SQL } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  batchEnrollments,
  batches,
  courses,
  membershipRoles,
  memberships,
  teacherAssignments,
} from "@/db/schema";
import { addDays, dayIn, type Day } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import { InputError } from "@/lib/input-error";
import { AccessError, requirePermission, type Access } from "@/modules/access";
import { writeAudit } from "@/modules/audit";

/** A teacher's or a student's time in a batch. Both work the same, except that only students move. */
export type PlaceKind = "teacher" | "student";

/** The two tables share these columns, so one set of queries serves both. */
const tableOf = (kind: PlaceKind) =>
  kind === "teacher"
    ? teacherAssignments
    : (batchEnrollments as unknown as typeof teacherAssignments);
const RESOURCE = { teacher: "teacher_assignment", student: "enrollment" };

export const today = () => dayIn(getEnv().TIME_ZONE);

export type Place = {
  id: string;
  batchId: string;
  batchName: string;
  courseName: string;
  batchArchived: boolean;
  personId: string;
  personName: string;
  /** Their access to WellTalk has ended. The place itself stays as it was. */
  personRemoved: boolean;
  startsOn: Day;
  /** The last day they are in the batch, or null when no end is set. */
  lastDay: Day | null;
  when: "now" | "later" | "before";
};

export function whenIs(
  { startsOn, endsBefore }: { startsOn: Day; endsBefore: Day | null },
  day: Day,
): Place["when"] {
  if (endsBefore && (endsBefore <= day || endsBefore === startsOn))
    return "before";
  return startsOn > day ? "later" : "now";
}

/** The caller has checked permission. */
export async function loadPlaces(
  { tenantId, tx }: TenantScope,
  kind: PlaceKind,
  where?: (table: typeof teacherAssignments) => SQL,
): Promise<Place[]> {
  const table = tableOf(kind);
  const rows = await tx
    .select({
      place: table,
      batch: batches,
      courseName: courses.name,
      person: memberships,
    })
    .from(table)
    .innerJoin(
      batches,
      and(eq(batches.tenantId, table.tenantId), eq(batches.id, table.batchId)),
    )
    .innerJoin(
      courses,
      and(
        eq(courses.tenantId, batches.tenantId),
        eq(courses.id, batches.courseId),
      ),
    )
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, table.tenantId),
        eq(memberships.id, table.membershipId),
      ),
    )
    .where(and(eq(table.tenantId, tenantId), where?.(table)))
    .orderBy(asc(memberships.name), asc(table.startsOn), asc(table.id));
  const day = today();
  return rows.map(({ place, batch, courseName, person }) => ({
    id: place.id,
    batchId: batch.id,
    batchName: batch.name,
    courseName,
    batchArchived: batch.archivedAt !== null,
    personId: person.id,
    personName: person.name,
    personRemoved: person.endedAt !== null,
    startsOn: place.startsOn,
    lastDay: place.endsBefore && addDays(place.endsBefore, -1),
    when: whenIs(place, day),
  }));
}

/** Both kinds of place one person has or had, for the Director. */
export async function placesOfPerson(access: Access, personId: string) {
  requirePermission(access, "batches.read");
  if (!z.uuid().safeParse(personId).success) throw new AccessError("not_found");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const mine = (t: typeof teacherAssignments) => eq(t.membershipId, personId);
    return {
      teaches: await loadPlaces(scope, "teacher", mine),
      studies: await loadPlaces(scope, "student", mine),
    };
  });
}

export async function readPlace(
  access: Access,
  kind: PlaceKind,
  id: string,
): Promise<Place> {
  requirePermission(access, "batches.read");
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
  const [place] = await getDatabase().withTenant(access.tenantId, (scope) =>
    loadPlaces(scope, kind, (t) => eq(t.id, id)),
  );
  if (!place) throw new AccessError("not_found");
  return place;
}

const record = (
  scope: TenantScope,
  access: Access,
  kind: PlaceKind,
  change: "created" | "changed" | "ended" | "moved",
  id: string,
  changedFields: string[] = [],
) =>
  writeAudit(scope, {
    actorMembershipId: access.membershipId,
    action: `${RESOURCE[kind]}.${change}`,
    resourceType: RESOURCE[kind],
    resourceId: id,
    changedFields,
  });

/** Changes to one batch wait for each other here, so the checks below cannot be passed twice at once. */
async function lockOpenBatches(
  { tenantId, tx }: TenantScope,
  ids: string[],
  field: string,
) {
  for (const id of [...new Set(ids)].sort()) {
    if (!z.uuid().safeParse(id).success)
      throw new InputError(field, "Choose a batch.");
    const [batch] = await tx
      .select()
      .from(batches)
      .where(and(eq(batches.tenantId, tenantId), eq(batches.id, id)))
      .for("update");
    if (!batch) throw new AccessError("not_found");
    if (batch.archivedAt)
      throw new InputError(field, "This batch is archived. Restore it first.");
  }
}

/** Holds the person's record, so their role or access cannot change meanwhile. */
async function lockHolder(
  { tenantId, tx }: TenantScope,
  kind: PlaceKind,
  id: string,
) {
  const missing = new InputError("person", `Choose a ${kind}.`);
  if (!z.uuid().safeParse(id).success) throw missing;
  const [person] = await tx
    .select({ id: memberships.id })
    .from(memberships)
    .where(
      and(
        eq(memberships.tenantId, tenantId),
        eq(memberships.id, id),
        isNull(memberships.endedAt),
      ),
    )
    .for("update");
  const [role] = await tx
    .select({ role: membershipRoles.role })
    .from(membershipRoles)
    .where(
      and(
        eq(membershipRoles.tenantId, tenantId),
        eq(membershipRoles.membershipId, id),
        eq(membershipRoles.role, kind),
      ),
    );
  if (!person || !role) throw missing;
}

type Dates = { startsOn: Day; endsBefore: Day | null };
const datesSchema = z
  .object({
    startsOn: z.iso.date("Enter the first day."),
    lastDay: z.union([
      z.literal("").transform(() => null),
      z.iso.date("Enter a full date, or leave it empty."),
    ]),
  })
  .refine((d) => !d.lastDay || d.lastDay >= d.startsOn, {
    path: ["lastDay"],
    message: "The last day is before the first day.",
  })
  .transform(({ startsOn, lastDay }): Dates => ({
    startsOn,
    endsBefore: lastDay && addDays(lastDay, 1),
  }));
type DatesInput = z.input<typeof datesSchema>;

const covers = (a: Dates, b: Dates) =>
  a.startsOn !== a.endsBefore &&
  b.startsOn !== b.endsBefore &&
  (!a.endsBefore || b.startsOn < a.endsBefore) &&
  (!b.endsBefore || a.startsOn < b.endsBefore);

async function refuseOverlap(
  { tenantId, tx }: TenantScope,
  kind: PlaceKind,
  place: Dates & { batchId: string; membershipId: string; id?: string },
) {
  const table = tableOf(kind);
  const others = await tx
    .select()
    .from(table)
    .where(
      and(
        eq(table.tenantId, tenantId),
        eq(table.batchId, place.batchId),
        eq(table.membershipId, place.membershipId),
      ),
    );
  if (others.some((other) => other.id !== place.id && covers(other, place)))
    throw new InputError(
      "form",
      `This ${kind} is already in that batch on these days.`,
    );
}

async function insertPlace(
  scope: TenantScope,
  kind: PlaceKind,
  place: Dates & { batchId: string; membershipId: string },
  movedFromId?: string,
) {
  await lockHolder(scope, kind, place.membershipId);
  await refuseOverlap(scope, kind, place);
  const values = { ...place, tenantId: scope.tenantId, movedFromId };
  const table = tableOf(kind);
  const [row] = await scope.tx
    .insert(table)
    .values(values)
    .returning({ id: table.id });
  return row!.id;
}

/** All of them or none. */
export async function addPlaces(
  access: Access,
  kind: PlaceKind,
  input: { batchId: string; personIds: string[] } & DatesInput,
) {
  requirePermission(access, "batches.manage");
  const dates = datesSchema.parse(input);
  const personIds = [...new Set(input.personIds)].sort();
  if (personIds.length === 0)
    throw new InputError("person", `Choose a ${kind}.`);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    await lockOpenBatches(scope, [input.batchId], "form");
    for (const membershipId of personIds) {
      const id = await insertPlace(scope, kind, {
        ...dates,
        batchId: input.batchId,
        membershipId,
      });
      await record(scope, access, kind, "created", id);
    }
  });
}

/** Finds the place, locks its batch and any other, then reads the place again under the lock. */
async function lockPlace(
  scope: TenantScope,
  kind: PlaceKind,
  id: string,
  toBatchId?: string,
) {
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
  const table = tableOf(kind);
  const find = () =>
    scope.tx
      .select()
      .from(table)
      .where(and(eq(table.tenantId, scope.tenantId), eq(table.id, id)));
  const [found] = await find();
  if (!found) throw new AccessError("not_found");
  await lockOpenBatches(
    scope,
    toBatchId === undefined ? [found.batchId] : [found.batchId, toBatchId],
    toBatchId === undefined ? "form" : "batch",
  );
  return (await find())[0]!;
}

async function updatePlace(
  { tenantId, tx }: TenantScope,
  kind: PlaceKind,
  id: string,
  dates: Partial<Dates>,
) {
  const table = tableOf(kind);
  await tx
    .update(table)
    .set(dates)
    .where(and(eq(table.tenantId, tenantId), eq(table.id, id)));
}

export async function changePlaceDates(
  access: Access,
  kind: PlaceKind,
  id: string,
  input: DatesInput,
) {
  requirePermission(access, "batches.manage");
  const dates = datesSchema.parse(input);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const place = await lockPlace(scope, kind, id);
    await refuseOverlap(scope, kind, { ...place, ...dates });
    const changed = [
      ...(place.startsOn === dates.startsOn ? [] : ["starts_on"]),
      ...(place.endsBefore === dates.endsBefore ? [] : ["ends_before"]),
    ];
    if (changed.length === 0) return;
    await updatePlace(scope, kind, id, dates);
    await record(scope, access, kind, "changed", id, changed);
  });
}

const laterOf = (a: Day, b: Day) => (a > b ? a : b);
const refuseEnded = (place: Dates) => {
  if (whenIs(place, today()) === "before")
    throw new InputError("form", "This has already ended.");
};

/** Holds from this moment: today no longer counts. */
export async function endPlace(access: Access, kind: PlaceKind, id: string) {
  requirePermission(access, "batches.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const place = await lockPlace(scope, kind, id);
    refuseEnded(place);
    await updatePlace(scope, kind, id, {
      endsBefore: laterOf(today(), place.startsOn),
    });
    await record(scope, access, kind, "ended", id, ["ends_before"]);
  });
}

/** Closes the old place and opens the new one on the same day. The old one stays as history. */
export async function moveStudent(
  access: Access,
  id: string,
  toBatchId: string,
) {
  requirePermission(access, "batches.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const place = await lockPlace(scope, "student", id, toBatchId);
    refuseEnded(place);
    if (place.batchId === toBatchId)
      throw new InputError("batch", "The student is already in this batch.");
    const day = laterOf(today(), place.startsOn);
    await updatePlace(scope, "student", id, { endsBefore: day });
    const newId = await insertPlace(
      scope,
      "student",
      {
        batchId: toBatchId,
        membershipId: place.membershipId,
        startsOn: day,
        endsBefore: null,
      },
      id,
    );
    await record(scope, access, "student", "moved", newId, ["batch_id"]);
  });
}

/** Everyone in any open batch today or later. */
export async function listPlacesNow(access: Access, kind: PlaceKind) {
  requirePermission(access, "batches.read");
  const places = await getDatabase().withTenant(access.tenantId, (scope) =>
    loadPlaces(scope, kind),
  );
  return places.filter((p) => p.when !== "before" && !p.batchArchived);
}

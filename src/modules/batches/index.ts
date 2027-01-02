import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  batches,
  courses,
  GROUP_FEEDBACK,
  type GroupFeedback,
} from "@/db/schema";
import type { Day } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import {
  AccessError,
  can,
  requirePermission,
  type Access,
} from "@/modules/access";
import { writeAudit } from "@/modules/audit";
import { loadPlaces, type Place, type PlaceKind } from "./places";

export * from "./places";

export type Course = { id: string; name: string; archived: boolean };
export type Batch = {
  id: string;
  name: string;
  courseId: string;
  courseName: string;
  startsOn: Day | null;
  endsOn: Day | null;
  /** What students see of shared feedback. */
  showMarks: boolean;
  groupFeedback: GroupFeedback;
  archived: boolean;
};
export type BatchSummary = Batch & {
  /** People in it today who still have access. */
  teachers: string[];
  students: number;
};

const checkId = (id: string) => {
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
};
const present = (place: Place) => place.when === "now" && !place.personRemoved;

async function loadBatches({ tenantId, tx }: TenantScope, id?: string) {
  const rows = await tx
    .select({ batch: batches, courseName: courses.name })
    .from(batches)
    .innerJoin(
      courses,
      and(
        eq(courses.tenantId, batches.tenantId),
        eq(courses.id, batches.courseId),
      ),
    )
    .where(
      and(eq(batches.tenantId, tenantId), id ? eq(batches.id, id) : undefined),
    )
    .orderBy(asc(courses.name), asc(batches.name), asc(batches.id));
  return rows.map(({ batch, courseName }): Batch => ({
    id: batch.id,
    name: batch.name,
    courseId: batch.courseId,
    courseName,
    startsOn: batch.startsOn,
    endsOn: batch.endsOn,
    showMarks: batch.showMarks,
    groupFeedback: batch.groupFeedback,
    archived: batch.archivedAt !== null,
  }));
}

async function loadCourses({ tenantId, tx }: TenantScope, id?: string) {
  const rows = await tx
    .select()
    .from(courses)
    .where(
      and(eq(courses.tenantId, tenantId), id ? eq(courses.id, id) : undefined),
    )
    .orderBy(asc(courses.name), asc(courses.id));
  return rows.map(({ id, name, archivedAt }): Course => ({
    id,
    name,
    archived: archivedAt !== null,
  }));
}

/** For the Director. */
export async function listCoursesAndBatches(
  access: Access,
): Promise<{ courses: Course[]; batches: BatchSummary[] }> {
  requirePermission(access, "batches.read");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const teachers = (await loadPlaces(scope, "teacher")).filter(present);
    const students = (await loadPlaces(scope, "student")).filter(present);
    return {
      courses: await loadCourses(scope),
      batches: (await loadBatches(scope)).map((batch) => ({
        ...batch,
        teachers: teachers
          .filter((place) => place.batchId === batch.id)
          .map((place) => place.personName),
        students: students.filter((place) => place.batchId === batch.id).length,
      })),
    };
  });
}

/** For the Director: everyone who is, was or will be in it. */
export async function readBatch(
  access: Access,
  id: string,
): Promise<Batch & { teachers: Place[]; students: Place[] }> {
  if (!can(access, "batches.read")) throw new AccessError("not_found");
  checkId(id);
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const [batch] = await loadBatches(scope, id);
    if (!batch) throw new AccessError("not_found");
    return {
      ...batch,
      teachers: await loadPlaces(scope, "teacher", (t) => eq(t.batchId, id)),
      students: await loadPlaces(scope, "student", (t) => eq(t.batchId, id)),
    };
  });
}

export async function readCourse(access: Access, id: string) {
  if (!can(access, "batches.read")) throw new AccessError("not_found");
  checkId(id);
  const [course] = await getDatabase().withTenant(access.tenantId, (scope) =>
    loadCourses(scope, id),
  );
  if (!course) throw new AccessError("not_found");
  return course;
}

/** What a teacher may know of a batch: its name and people's names, and nothing else about them. */
export type MyBatch = {
  id: string;
  name: string;
  courseName: string;
  teachers: string[];
  students: { id: string; name: string }[];
};

/** The batches someone is in today. A place that ended or has not begun shows nothing, and neither does an archive. */
async function loadMyBatches(
  scope: TenantScope,
  kind: PlaceKind,
  membershipId: string,
): Promise<MyBatch[]> {
  const mine = (
    await loadPlaces(scope, kind, (t) => eq(t.membershipId, membershipId))
  ).filter((place) => place.when === "now" && !place.batchArchived);
  if (mine.length === 0) return [];
  const ids = mine.map((place) => place.batchId);
  const teachers = await loadPlaces(scope, "teacher", (t) =>
    inArray(t.batchId, ids),
  );
  const students = await loadPlaces(scope, "student", (t) =>
    inArray(t.batchId, ids),
  );
  const inside = (places: Place[], batchId: string) =>
    places.filter((place) => place.batchId === batchId && present(place));
  return mine
    .map(({ batchId, batchName, courseName }) => ({
      id: batchId,
      name: batchName,
      courseName,
      teachers: inside(teachers, batchId).map((place) => place.personName),
      students: inside(students, batchId).map((place) => ({
        id: place.personId,
        name: place.personName,
      })),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function listTaughtBatches(access: Access): Promise<MyBatch[]> {
  requirePermission(access, "batches.read_assigned");
  return getDatabase().withTenant(access.tenantId, (scope) =>
    loadMyBatches(scope, "teacher", access.membershipId),
  );
}

/** Another teacher's batch gets the same answer as one that does not exist. */
export async function readTaughtBatch(
  access: Access,
  id: string,
): Promise<MyBatch> {
  if (!can(access, "batches.read_assigned")) throw new AccessError("not_found");
  checkId(id);
  const batch = (await listTaughtBatches(access)).find((b) => b.id === id);
  if (!batch) throw new AccessError("not_found");
  return batch;
}

/** The student's own batches, without the names of other students. */
export async function listOwnBatches(
  access: Access,
): Promise<Omit<MyBatch, "students">[]> {
  requirePermission(access, "batches.read_enrolled");
  const own = await getDatabase().withTenant(access.tenantId, (scope) =>
    loadMyBatches(scope, "student", access.membershipId),
  );
  return own.map(({ id, name, courseName, teachers }) => ({
    id,
    name,
    courseName,
    teachers,
  }));
}

const nameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(120, "Use at most 120 characters.");
const optionalDay = z.union([
  z.literal("").transform(() => null),
  z.iso.date("Enter a full date, or leave it empty."),
]);
const batchSchema = z
  .object({
    courseId: z.uuid("Choose a course."),
    name: nameSchema,
    startsOn: optionalDay,
    endsOn: optionalDay,
  })
  .refine((b) => !b.startsOn || !b.endsOn || b.endsOn >= b.startsOn, {
    path: ["endsOn"],
    message: "The last day is before the first day.",
  });
export type BatchInput = z.input<typeof batchSchema>;

const record = (
  scope: TenantScope,
  access: Access,
  resourceType: "course" | "batch",
  change: "created" | "changed" | "archived" | "restored",
  id: string,
  changedFields: string[] = [],
) =>
  writeAudit(scope, {
    actorMembershipId: access.membershipId,
    action: `${resourceType}.${change}`,
    resourceType,
    resourceId: id,
    changedFields,
  });

async function lockCourse({ tenantId, tx }: TenantScope, id: string) {
  checkId(id);
  const [course] = await tx
    .select()
    .from(courses)
    .where(and(eq(courses.tenantId, tenantId), eq(courses.id, id)))
    .for("update");
  if (!course) throw new AccessError("not_found");
  return course;
}

async function lockBatch({ tenantId, tx }: TenantScope, id: string) {
  checkId(id);
  const [batch] = await tx
    .select()
    .from(batches)
    .where(and(eq(batches.tenantId, tenantId), eq(batches.id, id)))
    .for("update");
  if (!batch) throw new AccessError("not_found");
  return batch;
}

async function requireOpenCourse(scope: TenantScope, id: string) {
  if ((await lockCourse(scope, id)).archivedAt)
    throw new InputError(
      "courseId",
      "This course is archived. Restore it first.",
    );
}

export async function createCourse(access: Access, input: { name: string }) {
  requirePermission(access, "batches.manage");
  const { name } = z.object({ name: nameSchema }).parse(input);
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const [course] = await scope.tx
      .insert(courses)
      .values({ tenantId: scope.tenantId, name })
      .returning({ id: courses.id });
    await record(scope, access, "course", "created", course!.id, ["name"]);
    return course!.id;
  });
}

export async function changeCourse(
  access: Access,
  id: string,
  input: { name: string },
) {
  requirePermission(access, "batches.manage");
  const { name } = z.object({ name: nameSchema }).parse(input);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    if ((await lockCourse(scope, id)).name === name) return;
    await scope.tx
      .update(courses)
      .set({ name })
      .where(and(eq(courses.tenantId, scope.tenantId), eq(courses.id, id)));
    await record(scope, access, "course", "changed", id, ["name"]);
  });
}

export async function archiveCourse(
  access: Access,
  id: string,
  archived: boolean,
) {
  requirePermission(access, "batches.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const course = await lockCourse(scope, id);
    if ((course.archivedAt !== null) === archived) return;
    const open = await scope.tx.$count(
      batches,
      and(
        eq(batches.tenantId, scope.tenantId),
        eq(batches.courseId, id),
        isNull(batches.archivedAt),
      ),
    );
    if (archived && open > 0)
      throw new InputError("form", "Archive its batches first.");
    await scope.tx
      .update(courses)
      .set({ archivedAt: archived ? new Date() : null })
      .where(and(eq(courses.tenantId, scope.tenantId), eq(courses.id, id)));
    await record(
      scope,
      access,
      "course",
      archived ? "archived" : "restored",
      id,
    );
  });
}

export async function createBatch(access: Access, input: BatchInput) {
  requirePermission(access, "batches.manage");
  const values = batchSchema.parse(input);
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    await requireOpenCourse(scope, values.courseId);
    const [batch] = await scope.tx
      .insert(batches)
      .values({ ...values, tenantId: scope.tenantId })
      .returning({ id: batches.id });
    await record(scope, access, "batch", "created", batch!.id, ["name"]);
    return batch!.id;
  });
}

const BATCH_FIELDS = {
  name: "name",
  courseId: "course_id",
  startsOn: "starts_on",
  endsOn: "ends_on",
} as const;

export async function changeBatch(
  access: Access,
  id: string,
  input: BatchInput,
) {
  requirePermission(access, "batches.manage");
  const values = batchSchema.parse(input);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    // Course before batch, as everywhere, so two changes cannot wait for each other for ever.
    await requireOpenCourse(scope, values.courseId);
    const batch = await lockBatch(scope, id);
    const changed = (
      Object.keys(BATCH_FIELDS) as (keyof typeof BATCH_FIELDS)[]
    ).filter((field) => batch[field] !== values[field]);
    if (changed.length === 0) return;
    await scope.tx
      .update(batches)
      .set(values)
      .where(and(eq(batches.tenantId, scope.tenantId), eq(batches.id, id)));
    await record(
      scope,
      access,
      "batch",
      "changed",
      id,
      changed.map((field) => BATCH_FIELDS[field]),
    );
  });
}

const viewSchema = z.object({
  showMarks: z
    .enum(["no", "yes"], "Choose one.")
    .transform((choice) => choice === "yes"),
  groupFeedback: z.enum(GROUP_FEEDBACK, "Choose one."),
});
export type StudentViewInput = z.input<typeof viewSchema>;

/** What students of this batch see of shared feedback. It counts from the next page they open, also for the past. */
export async function changeStudentView(
  access: Access,
  id: string,
  input: StudentViewInput,
) {
  requirePermission(access, "batches.manage");
  const values = viewSchema.parse(input);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const batch = await lockBatch(scope, id);
    const changed = [
      batch.showMarks !== values.showMarks && "show_marks",
      batch.groupFeedback !== values.groupFeedback && "group_feedback",
    ].filter((field) => field !== false);
    if (changed.length === 0) return;
    await scope.tx
      .update(batches)
      .set(values)
      .where(and(eq(batches.tenantId, scope.tenantId), eq(batches.id, id)));
    await record(scope, access, "batch", "changed", id, changed);
  });
}

/** Its people keep their places, so restoring it brings everything back. Teachers and students no longer see it. */
export async function archiveBatch(
  access: Access,
  id: string,
  archived: boolean,
) {
  requirePermission(access, "batches.manage");
  checkId(id);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const [found] = await loadBatches(scope, id);
    if (!found) throw new AccessError("not_found");
    if (!archived && (await lockCourse(scope, found.courseId)).archivedAt)
      throw new InputError("form", "Its course is archived. Restore it first.");
    const batch = await lockBatch(scope, id);
    if ((batch.archivedAt !== null) === archived) return;
    await scope.tx
      .update(batches)
      .set({ archivedAt: archived ? new Date() : null })
      .where(and(eq(batches.tenantId, scope.tenantId), eq(batches.id, id)));
    await record(
      scope,
      access,
      "batch",
      archived ? "archived" : "restored",
      id,
    );
  });
}

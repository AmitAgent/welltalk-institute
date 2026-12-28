import { randomUUID } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  batches,
  practiceAssignments,
  practiceTasks,
  PRACTICE_KINDS,
  type PracticeItem,
} from "@/db/schema";
import { InputError } from "@/lib/input-error";
import { today } from "@/lib/today";
import { AccessError, requirePermission, type Access } from "@/modules/access";
import { taughtBatches } from "@/modules/activities/records";
import { loadPlaces } from "@/modules/batches/places";
import { taughtCourses } from "@/modules/quizzes/questions";
import {
  loadAssignments,
  loadPractised,
  loadTasks,
  recordPractice,
  type Assignment,
  type PracticeAttempt,
  type Task,
} from "./records";
import { wordsOf } from "./rules";

export type { Assignment, PracticeAttempt, Task };

export const MAX_ITEMS = 10;
/** Each has its own countdown, and a practice should stay short. */
export const MAX_PROMPTS = 3;
const CHANGED_MEANWHILE =
  "Someone changed this practice in the meantime. Open it again.";

export type TaskList = {
  courses: { id: string; name: string }[];
  course: { id: string; name: string } | null;
  tasks: Task[];
};

/** The practice of one course, or of the first when none is named. */
export async function listTasks(
  access: Access,
  courseId?: string,
): Promise<TaskList> {
  requirePermission(access, "practice.manage");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const courses = [...(await taughtCourses(scope, access))].map(
      ([id, name]) => ({ id, name }),
    );
    const course = courseId
      ? courses.find((one) => one.id === courseId)
      : (courses[0] ?? null);
    if (course === undefined) throw new AccessError("not_found");
    return {
      courses,
      course,
      tasks: course ? await loadTasks(scope, { courseIds: [course.id] }) : [],
    };
  });
}

/** For a teacher of the course only. */
async function requireTask(
  scope: TenantScope,
  access: Access,
  id: string,
): Promise<Task> {
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
  const [task] = await loadTasks(scope, { ids: [id] });
  if (!task || !(await taughtCourses(scope, access)).has(task.courseId))
    throw new AccessError("not_found");
  return task;
}
async function lockTask(scope: TenantScope, access: Access, id: string) {
  await requireTask(scope, access, id);
  await scope.tx
    .select({ id: practiceTasks.id })
    .from(practiceTasks)
    .where(
      and(eq(practiceTasks.tenantId, scope.tenantId), eq(practiceTasks.id, id)),
    )
    .for("update");
  return requireTask(scope, access, id);
}
async function lockOpenTask(scope: TenantScope, access: Access, id: string) {
  const task = await lockTask(scope, access, id);
  if (task.archived) throw new InputError("form", "This practice is archived.");
  return task;
}

export type TaskBatch = {
  id: string;
  name: string;
  students: { id: string; name: string }[];
};
/** This teacher's batches of a course, with today's students. */
async function batchesOf(
  scope: TenantScope,
  access: Access,
  courseId: string,
): Promise<TaskBatch[]> {
  const taught = await taughtBatches(scope, access);
  if (taught.size === 0) return [];
  const rows = await scope.tx
    .select({ id: batches.id, name: batches.name })
    .from(batches)
    .where(
      and(
        eq(batches.tenantId, scope.tenantId),
        eq(batches.courseId, courseId),
        inArray(batches.id, [...taught.keys()]),
      ),
    )
    .orderBy(batches.name);
  if (rows.length === 0) return [];
  const places = await loadPlaces(scope, "student", (t) =>
    inArray(
      t.batchId,
      rows.map((row) => row.id),
    ),
  );
  return rows.map((row) => ({
    ...row,
    students: places
      .filter(
        (place) =>
          place.batchId === row.id &&
          place.when === "now" &&
          !place.personRemoved,
      )
      .map((place) => ({ id: place.personId, name: place.personName })),
  }));
}

export type FullTask = Task & {
  batches: TaskBatch[];
  assignments: Assignment[];
  /** Of the students in this teacher's batches, the newest first. */
  attempts: PracticeAttempt[];
};

export async function readTask(access: Access, id: string): Promise<FullTask> {
  requirePermission(access, "practice.manage");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const task = await requireTask(scope, access, id);
    const own = await batchesOf(scope, access, task.courseId);
    const students = own.flatMap((batch) => batch.students);
    return {
      ...task,
      batches: own,
      assignments: (
        await loadAssignments(
          scope,
          own.map((batch) => batch.id),
        )
      ).filter((one) => one.taskId === id),
      attempts: await loadPractised(scope, {
        studentIds: [...new Set(students.map((student) => student.id))],
        taskId: id,
      }),
    };
  });
}

/** What a student handed in, for a teacher of a batch they are in now. */
export async function readPractised(
  access: Access,
  attemptId: string,
): Promise<PracticeAttempt> {
  requirePermission(access, "practice.manage");
  if (!z.uuid().safeParse(attemptId).success)
    throw new AccessError("not_found");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const [attempt] = await loadPractised(scope, { id: attemptId });
    if (!attempt) throw new AccessError("not_found");
    const own = await batchesOf(scope, access, attempt.courseId);
    if (
      !own.some((batch) =>
        batch.students.some((student) => student.id === attempt.studentId),
      )
    )
      throw new AccessError("not_found");
    return attempt;
  });
}

const line = (max: number, missing?: string) => {
  const text = z.string().trim().max(max, `Use at most ${max} characters.`);
  return missing ? text.min(1, missing) : text;
};
const taskSchema = z
  .object({
    kind: z.enum(PRACTICE_KINDS, "Choose one."),
    title: line(120, "Enter a title."),
    topic: line(80, "Enter the topic."),
    /** For speaking prompts only. */
    seconds: z.coerce
      .number<string>("Enter the seconds as a number.")
      .int("Enter whole seconds.")
      .min(15, "Use 15 to 600 seconds.")
      .max(600, "Use 15 to 600 seconds."),
    items: z
      .array(
        z.object({
          /** Null for a new one. */
          id: z.uuid().nullable(),
          prompt: line(1000),
          choices: z.array(line(200)).max(6),
          correct: z.number().int().min(0).max(5).nullable(),
          /** One on each line. */
          accepted: line(1000),
          example: line(2000),
          explanation: line(1000),
        }),
      )
      .min(1, "Add at least one.")
      .max(MAX_ITEMS, `Use at most ${MAX_ITEMS}.`),
  })
  .transform((input, context) => {
    const { kind, title, topic } = input;
    let stopped = false;
    const stop = (i: number, field: string, message: string) => {
      stopped = true;
      context.addIssue({
        code: "custom",
        path: [`items.${i}.${field}`],
        message,
      });
    };
    if (kind === "speaking" && input.items.length > MAX_PROMPTS) {
      context.addIssue({
        code: "custom",
        path: ["items"],
        message: `Use at most ${MAX_PROMPTS} prompts.`,
      });
      return z.NEVER;
    }
    const items = input.items.map((one, i): PracticeItem => {
      const base = {
        id: one.id ?? randomUUID(),
        prompt: one.prompt,
        choices: null,
        accepted: [] as string[],
        example: "",
        explanation: one.explanation,
      };
      const lines = one.accepted
        .split(/\r?\n/)
        .map((text) => text.trim())
        .filter(Boolean);
      if (!one.prompt && kind !== "sentence")
        stop(i, "prompt", "Enter the question.");
      if (kind === "speaking") {
        if (!one.example)
          stop(
            i,
            "example",
            "Write an example answer. Students compare theirs with it.",
          );
        return { ...base, example: one.example };
      }
      if (kind === "vocabulary") {
        const right =
          one.correct === null ? undefined : one.choices[one.correct];
        const choices = one.choices.filter(Boolean);
        if (choices.length < 2) stop(i, "choices", "Enter at least 2 choices.");
        else if (
          new Set(choices.map((c) => c.toLowerCase())).size < choices.length
        )
          stop(i, "choices", "Two choices are the same.");
        else if (!right) stop(i, "correct", "Mark the right answer.");
        return { ...base, choices, accepted: right ? [right] : [] };
      }
      if (lines.length === 0)
        stop(i, "accepted", "Enter at least one right answer.");
      if (kind === "sentence" && lines.length > 0) {
        const sorted = (text: string) =>
          wordsOf(text.toLowerCase()).sort().join(" ");
        const length = wordsOf(lines[0]!).length;
        if (length < 3 || length > 20)
          stop(i, "accepted", "Use a sentence of 3 to 20 words.");
        else if (lines.some((text) => sorted(text) !== sorted(lines[0]!)))
          stop(i, "accepted", "Every line must use exactly the same words.");
      }
      return { ...base, accepted: lines };
    });
    if (stopped) return z.NEVER;
    return {
      kind,
      title,
      topic,
      seconds: kind === "speaking" ? input.seconds : null,
      items,
    };
  });
export type TaskInput = z.input<typeof taskSchema>;

export async function createTask(
  access: Access,
  courseId: string,
  input: TaskInput,
) {
  requirePermission(access, "practice.manage");
  const values = taskSchema.parse(input);
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    if (!(await taughtCourses(scope, access)).has(courseId))
      throw new AccessError("not_found");
    const [row] = await scope.tx
      .insert(practiceTasks)
      .values({
        ...values,
        tenantId: scope.tenantId,
        courseId,
        createdByMembershipId: access.membershipId,
      })
      .returning({ id: practiceTasks.id });
    await recordPractice(scope, access, "created", row!.id);
    return row!.id;
  });
}

const update = (
  { tenantId, tx }: TenantScope,
  id: string,
  values: Partial<typeof practiceTasks.$inferInsert>,
) =>
  tx
    .update(practiceTasks)
    .set(values)
    .where(and(eq(practiceTasks.tenantId, tenantId), eq(practiceTasks.id, id)));

/** Attempts keep the words they were made with. */
export async function changeTask(
  access: Access,
  id: string,
  input: TaskInput,
  seenRev: number,
) {
  requirePermission(access, "practice.manage");
  const values = taskSchema.parse(input);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const task = await lockOpenTask(scope, access, id);
    if (task.rev !== seenRev) throw new InputError("form", CHANGED_MEANWHILE);
    // The kind says how earlier attempts are read, so it stays.
    if (task.kind !== values.kind)
      throw new InputError("kind", "The kind cannot be changed.");
    await update(scope, id, { ...values, rev: task.rev + 1 });
    await recordPractice(scope, access, "changed", id);
  });
}

export async function openTask(access: Access, id: string, open: boolean) {
  requirePermission(access, "practice.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const task = await lockOpenTask(scope, access, id);
    if (task.opened === open) return;
    await update(scope, id, { openedAt: open ? new Date() : null });
    await recordPractice(scope, access, open ? "opened" : "closed", id);
  });
}

export async function archiveTask(
  access: Access,
  id: string,
  archived: boolean,
) {
  requirePermission(access, "practice.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const task = await lockTask(scope, access, id);
    if (task.archived === archived) return;
    await update(scope, id, { archivedAt: archived ? new Date() : null });
    await recordPractice(scope, access, archived ? "archived" : "restored", id);
  });
}

const assignSchema = z.object({
  batchId: z.uuid("Choose a batch."),
  /** Empty for the whole batch. */
  studentId: z.union([z.literal(""), z.uuid()]),
  dueOn: z.union([z.literal(""), z.iso.date("Enter a day.")]),
  note: line(300),
});
export type AssignInput = z.input<typeof assignSchema>;

export async function assignTask(
  access: Access,
  id: string,
  input: AssignInput,
) {
  requirePermission(access, "practice.manage");
  const { batchId, studentId, dueOn, note } = assignSchema.parse(input);
  if (dueOn && dueOn < today())
    throw new InputError("dueOn", "Choose today or a later day.");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const task = await lockOpenTask(scope, access, id);
    const batch = (await batchesOf(scope, access, task.courseId)).find(
      (one) => one.id === batchId,
    );
    if (!batch) throw new AccessError("not_found");
    if (studentId && !batch.students.some((one) => one.id === studentId))
      throw new AccessError("not_found");
    const same = (await loadAssignments(scope, [batchId])).some(
      (one) => one.taskId === id && one.studentId === (studentId || null),
    );
    if (same)
      throw new InputError("form", "They have it already. Take it back first.");
    await scope.tx.insert(practiceAssignments).values({
      tenantId: scope.tenantId,
      taskId: id,
      batchId,
      membershipId: studentId || null,
      dueOn: dueOn || null,
      note,
      assignedByMembershipId: access.membershipId,
    });
    await recordPractice(scope, access, "assigned", id);
  });
}

export async function endAssignment(
  access: Access,
  id: string,
  assignmentId: string,
) {
  requirePermission(access, "practice.manage");
  if (!z.uuid().safeParse(assignmentId).success)
    throw new AccessError("not_found");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    await requireTask(scope, access, id);
    const taught = [...(await taughtBatches(scope, access)).keys()];
    const ended = await scope.tx
      .update(practiceAssignments)
      .set({ endedAt: new Date() })
      .where(
        and(
          eq(practiceAssignments.tenantId, scope.tenantId),
          eq(practiceAssignments.id, assignmentId),
          eq(practiceAssignments.taskId, id),
          inArray(practiceAssignments.batchId, taught),
          isNull(practiceAssignments.endedAt),
        ),
      )
      .returning({ id: practiceAssignments.id });
    if (ended.length === 0) throw new AccessError("not_found");
    await recordPractice(scope, access, "unassigned", id);
  });
}

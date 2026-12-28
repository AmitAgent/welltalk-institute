import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import { batches, practiceAttempts } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import {
  AccessError,
  can,
  requirePermission,
  type Access,
} from "@/modules/access";
import { ownBatchIds } from "@/modules/resources/student";
import {
  loadAssignments,
  loadPractised,
  loadTasks,
  type PracticeAttempt,
  type Task,
} from "./records";
import {
  withoutAnswers,
  type OpenItem,
  type PracticeCounts,
  type PracticeKind,
} from "./rules";

export type OwnTask = {
  id: string;
  kind: PracticeKind;
  title: string;
  topic: string;
  items: number;
  seconds: number | null;
  /** The day of the last attempt. */
  lastDay: string | null;
};
export type OwnAssigned = OwnTask & {
  by: string;
  note: string;
  dueOn: string | null;
  /** Handed in since it was given. */
  done: boolean;
};
export type OwnTry = {
  id: string;
  taskId: string;
  title: string;
  topic: string;
  kind: PracticeKind;
  day: string;
  at: Date;
  counts: PracticeCounts | null;
};
export type OwnPractice = {
  assigned: OwnAssigned[];
  choose: OwnTask[];
  history: OwnTry[];
};

const tryOf = (attempt: PracticeAttempt): OwnTry => ({
  id: attempt.id,
  taskId: attempt.taskId,
  title: attempt.title,
  topic: attempt.topic,
  kind: attempt.kind,
  day: attempt.day,
  at: attempt.at,
  counts: attempt.counts,
});

/** What this student may do today: given to them or their batch, or open to the course of their batch. */
async function loadOwn(
  scope: TenantScope,
  access: Pick<Access, "membershipId">,
) {
  const batchIds = await ownBatchIds(scope, access);
  if (batchIds.length === 0) return { tasks: [], assignments: [] };
  const courses = await scope.tx
    .selectDistinct({ id: batches.courseId })
    .from(batches)
    .where(
      and(eq(batches.tenantId, scope.tenantId), inArray(batches.id, batchIds)),
    );
  const mine = (await loadAssignments(scope, batchIds)).filter(
    (one) => !one.studentId || one.studentId === access.membershipId,
  );
  const tasks = (
    await loadTasks(scope, { courseIds: courses.map((course) => course.id) })
  ).filter(
    (task) =>
      !task.archived &&
      (task.opened || mine.some((one) => one.taskId === task.id)),
  );
  return {
    tasks,
    assignments: mine.filter((one) =>
      tasks.some((task) => task.id === one.taskId),
    ),
  };
}

/** Assigned practice comes first, and what was not done yet before the rest. Used by the growth profile too. */
export async function loadOwnPractice(
  scope: TenantScope,
  access: Pick<Access, "membershipId">,
): Promise<OwnPractice> {
  const { tasks, assignments } = await loadOwn(scope, access);
  const attempts = await loadPractised(scope, {
    studentIds: [access.membershipId],
  });
  const about = (task: Task): OwnTask => ({
    id: task.id,
    kind: task.kind,
    title: task.title,
    topic: task.topic,
    items: task.items.length,
    seconds: task.seconds,
    lastDay: attempts.find((one) => one.taskId === task.id)?.day ?? null,
  });
  const assigned = new Map<string, OwnAssigned>();
  for (const one of assignments) {
    // Given to the batch and to them: the newest one counts.
    if (assigned.has(one.taskId)) continue;
    assigned.set(one.taskId, {
      ...about(tasks.find((task) => task.id === one.taskId)!),
      by: one.by,
      note: one.note,
      dueOn: one.dueOn,
      done: attempts.some(
        (attempt) =>
          attempt.taskId === one.taskId && attempt.at >= one.createdAt,
      ),
    });
  }
  return {
    assigned: [...assigned.values()].sort(
      (a, b) =>
        Number(a.done) - Number(b.done) ||
        (a.dueOn ?? "9").localeCompare(b.dueOn ?? "9"),
    ),
    choose: tasks.filter((task) => !assigned.has(task.id)).map(about),
    history: attempts.map(tryOf),
  };
}

export async function listOwnPractice(access: Access): Promise<OwnPractice> {
  requirePermission(access, "practice.do");
  return getDatabase().withTenant(access.tenantId, (scope) =>
    loadOwnPractice(scope, access),
  );
}

async function requireOwnTask(scope: TenantScope, access: Access, id: string) {
  const task = (await loadOwn(scope, access)).tasks.find(
    (one) => one.id === id,
  );
  if (!task) throw new AccessError("not_found");
  return task;
}

export type OwnTaskPage = {
  id: string;
  kind: PracticeKind;
  title: string;
  topic: string;
  seconds: number | null;
  rev: number;
  items: OpenItem[];
  tries: OwnTry[];
};

export async function readOwnTask(
  access: Access,
  id: string,
): Promise<OwnTaskPage> {
  if (!can(access, "practice.do")) throw new AccessError("not_found");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const task = await requireOwnTask(scope, access, id);
    const attempts = await loadPractised(scope, {
      studentIds: [access.membershipId],
      taskId: id,
    });
    return {
      id: task.id,
      kind: task.kind,
      title: task.title,
      topic: task.topic,
      seconds: task.seconds,
      rev: task.rev,
      items: task.items.map((item) => withoutAnswers(task.kind, item)),
      tries: attempts.map(tryOf),
    };
  });
}

const handInSchema = z.object({
  attemptId: z.uuid(),
  rev: z.number().int(),
  answers: z.record(z.uuid(), z.string().max(3000)),
});
export type HandInInput = z.input<typeof handInSchema>;

/** Sent twice, it is still one attempt. */
export async function handInPractice(
  access: Access,
  id: string,
  input: HandInInput,
): Promise<void> {
  requirePermission(access, "practice.do");
  const { attemptId, rev, answers } = handInSchema.parse(input);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const [known] = await loadPractised(scope, { id: attemptId });
    if (known) {
      if (known.studentId !== access.membershipId || known.taskId !== id)
        throw new AccessError("not_found");
      return;
    }
    const task = await requireOwnTask(scope, access, id);
    if (task.rev !== rev)
      throw new InputError(
        "form",
        "Your teacher has just changed this practice. Open the page again.",
      );
    const own = Object.fromEntries(
      task.items.map((item) => [
        item.id,
        (answers[item.id] ?? "").replaceAll("\u0000", ""),
      ]),
    );
    if (Object.values(own).every((answer) => !answer.trim()))
      throw new InputError("form", "Write at least one answer first.");
    await scope.tx
      .insert(practiceAttempts)
      .values({
        id: attemptId,
        tenantId: scope.tenantId,
        taskId: id,
        membershipId: access.membershipId,
        items: task.items,
        answers: own,
      })
      .onConflictDoNothing();
  });
}

/** Their own, also after they left the batch. */
export async function readOwnTry(
  access: Access,
  attemptId: string,
): Promise<PracticeAttempt & { again: boolean }> {
  if (!can(access, "practice.do") || !z.uuid().safeParse(attemptId).success)
    throw new AccessError("not_found");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const [attempt] = await loadPractised(scope, { id: attemptId });
    if (attempt?.studentId !== access.membershipId)
      throw new AccessError("not_found");
    const { tasks } = await loadOwn(scope, access);
    return {
      ...attempt,
      again: tasks.some((task) => task.id === attempt.taskId),
    };
  });
}

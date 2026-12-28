import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import type { TenantScope } from "@/db";
import {
  batches,
  memberships,
  practiceAssignments,
  practiceAttempts,
  practiceTasks,
  type PracticeItem,
  type PracticeKind,
} from "@/db/schema";
import { dayIn } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import type { Access } from "@/modules/access";
import { writeAudit } from "@/modules/audit";
import {
  checkAnswer,
  countRight,
  type PracticeCounts,
  type PracticeOutcome,
} from "./rules";

export type Task = {
  id: string;
  courseId: string;
  kind: PracticeKind;
  title: string;
  topic: string;
  seconds: number | null;
  items: PracticeItem[];
  rev: number;
  opened: boolean;
  archived: boolean;
};

export async function loadTasks(
  { tenantId, tx }: TenantScope,
  where: { ids: string[] } | { courseIds: string[] },
): Promise<Task[]> {
  const [column, list] =
    "ids" in where
      ? [practiceTasks.id, where.ids]
      : [practiceTasks.courseId, where.courseIds];
  if (list.length === 0) return [];
  const rows = await tx
    .select()
    .from(practiceTasks)
    .where(and(eq(practiceTasks.tenantId, tenantId), inArray(column, list)))
    .orderBy(asc(practiceTasks.topic), asc(practiceTasks.createdAt));
  return rows.map((row) => ({
    id: row.id,
    courseId: row.courseId,
    kind: row.kind,
    title: row.title,
    topic: row.topic,
    seconds: row.seconds,
    items: row.items,
    rev: row.rev,
    opened: row.openedAt !== null,
    archived: row.archivedAt !== null,
  }));
}

export type Assignment = {
  id: string;
  taskId: string;
  batchId: string;
  batchName: string;
  /** Null for the whole batch. */
  studentId: string | null;
  dueOn: string | null;
  note: string;
  by: string;
  createdAt: Date;
};

/** Only those that were not taken back. The newest first. */
export async function loadAssignments(
  { tenantId, tx }: TenantScope,
  batchIds: string[],
): Promise<Assignment[]> {
  if (batchIds.length === 0) return [];
  const rows = await tx
    .select({
      one: practiceAssignments,
      batchName: batches.name,
      by: memberships.name,
    })
    .from(practiceAssignments)
    .innerJoin(
      batches,
      and(
        eq(batches.tenantId, practiceAssignments.tenantId),
        eq(batches.id, practiceAssignments.batchId),
      ),
    )
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, practiceAssignments.tenantId),
        eq(memberships.id, practiceAssignments.assignedByMembershipId),
      ),
    )
    .where(
      and(
        eq(practiceAssignments.tenantId, tenantId),
        inArray(practiceAssignments.batchId, batchIds),
        isNull(practiceAssignments.endedAt),
      ),
    )
    .orderBy(desc(practiceAssignments.createdAt));
  return rows.map(({ one, batchName, by }) => ({
    id: one.id,
    taskId: one.taskId,
    batchId: one.batchId,
    batchName,
    studentId: one.membershipId,
    dueOn: one.dueOn,
    note: one.note,
    by,
    createdAt: one.createdAt,
  }));
}

export type PracticeAnswer = {
  id: string;
  prompt: string;
  choices: string[] | null;
  answer: string;
  outcome: PracticeOutcome;
  /** What the teacher wrote: the checked answers, or an example for a speaking prompt. */
  accepted: string[];
  example: string;
  explanation: string;
};
export type PracticeAttempt = {
  id: string;
  taskId: string;
  courseId: string;
  title: string;
  topic: string;
  kind: PracticeKind;
  studentId: string;
  studentName: string;
  at: Date;
  day: string;
  counts: PracticeCounts | null;
  answers: PracticeAnswer[];
};

/** The newest first. The caller has checked whose they are. */
export async function loadPractised(
  { tenantId, tx }: TenantScope,
  where: { id: string } | { studentIds: string[]; taskId?: string },
): Promise<PracticeAttempt[]> {
  if ("studentIds" in where && where.studentIds.length === 0) return [];
  const rows = await tx
    .select({
      attempt: practiceAttempts,
      task: practiceTasks,
      name: memberships.name,
    })
    .from(practiceAttempts)
    .innerJoin(
      practiceTasks,
      and(
        eq(practiceTasks.tenantId, practiceAttempts.tenantId),
        eq(practiceTasks.id, practiceAttempts.taskId),
      ),
    )
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, practiceAttempts.tenantId),
        eq(memberships.id, practiceAttempts.membershipId),
      ),
    )
    .where(
      and(
        eq(practiceAttempts.tenantId, tenantId),
        ...("id" in where
          ? [eq(practiceAttempts.id, where.id)]
          : [
              inArray(practiceAttempts.membershipId, where.studentIds),
              where.taskId
                ? eq(practiceAttempts.taskId, where.taskId)
                : undefined,
            ]),
      ),
    )
    .orderBy(desc(practiceAttempts.createdAt));
  const zone = getEnv().TIME_ZONE;
  return rows.map(({ attempt, task, name }) => ({
    id: attempt.id,
    taskId: task.id,
    courseId: task.courseId,
    title: task.title,
    topic: task.topic,
    kind: task.kind,
    studentId: attempt.membershipId,
    studentName: name,
    at: attempt.createdAt,
    day: dayIn(zone, attempt.createdAt),
    counts: countRight(task.kind, attempt.items, attempt.answers),
    answers: attempt.items.map((item) => ({
      id: item.id,
      prompt: item.prompt,
      choices: item.choices,
      answer: attempt.answers[item.id] ?? "",
      outcome: checkAnswer(task.kind, item, attempt.answers[item.id]),
      accepted: item.accepted,
      example: item.example,
      explanation: item.explanation,
    })),
  }));
}

export const recordPractice = (
  scope: TenantScope,
  access: Access,
  change:
    | "created"
    | "changed"
    | "opened"
    | "closed"
    | "archived"
    | "restored"
    | "assigned"
    | "unassigned",
  id: string,
) =>
  writeAudit(scope, {
    actorMembershipId: access.membershipId,
    action: `practice.${change}`,
    resourceType: "practice",
    resourceId: id,
  });

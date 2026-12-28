import {
  and,
  asc,
  desc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
} from "drizzle-orm";
import { z } from "zod";
import type { TenantScope } from "@/db";
import {
  batches,
  memberships,
  quizAnswers,
  quizAttempts,
  quizKeys,
  quizMarks,
  quizVariants,
  quizzes,
  type QuizPart,
} from "@/db/schema";
import { InputError } from "@/lib/input-error";
import { AccessError, type Access } from "@/modules/access";
import { taughtBatches } from "@/modules/activities/records";
import { writeAudit } from "@/modules/audit";

export type Quiz = {
  id: string;
  batchId: string;
  batchName: string;
  courseId: string;
  title: string;
  minutes: number;
  opensAt: Date;
  closesAt: Date;
  parts: QuizPart[];
  published: boolean;
  archived: boolean;
};
export type QuizState = "draft" | "upcoming" | "open" | "closed";
export const stateAt = (quiz: Quiz, now: Date): QuizState =>
  !quiz.published
    ? "draft"
    : now < quiz.opensAt
      ? "upcoming"
      : now < quiz.closesAt
        ? "open"
        : "closed";

export async function loadQuizzes(
  { tenantId, tx }: TenantScope,
  where: { ids: string[] } | { batchIds: string[] },
): Promise<Quiz[]> {
  const [column, list] =
    "ids" in where
      ? [quizzes.id, where.ids]
      : [quizzes.batchId, where.batchIds];
  if (list.length === 0) return [];
  const rows = await tx
    .select({
      quiz: quizzes,
      batchName: batches.name,
      courseId: batches.courseId,
    })
    .from(quizzes)
    .innerJoin(
      batches,
      and(
        eq(batches.tenantId, quizzes.tenantId),
        eq(batches.id, quizzes.batchId),
      ),
    )
    .where(and(eq(quizzes.tenantId, tenantId), inArray(column, list)))
    .orderBy(desc(quizzes.opensAt), desc(quizzes.createdAt));
  return rows.map(({ quiz, batchName, courseId }) => ({
    id: quiz.id,
    batchId: quiz.batchId,
    batchName,
    courseId,
    title: quiz.title,
    minutes: quiz.minutes,
    opensAt: quiz.opensAt,
    closesAt: quiz.closesAt,
    parts: quiz.parts,
    published: quiz.publishedAt !== null,
    archived: quiz.archivedAt !== null,
  }));
}

export async function requireOwnQuiz(
  scope: TenantScope,
  access: Access,
  id: string,
): Promise<Quiz> {
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
  const [quiz] = await loadQuizzes(scope, { ids: [id] });
  if (!quiz || !(await taughtBatches(scope, access)).has(quiz.batchId))
    throw new AccessError("not_found");
  return quiz;
}

/** Changes to a quiz, and students who begin it, wait for each other. */
export const lockQuiz = ({ tenantId, tx }: TenantScope, id: string) =>
  tx
    .select({ id: quizzes.id })
    .from(quizzes)
    .where(and(eq(quizzes.tenantId, tenantId), eq(quizzes.id, id)))
    .for("update");

export async function lockOwnQuiz(
  scope: TenantScope,
  access: Access,
  id: string,
): Promise<Quiz> {
  await requireOwnQuiz(scope, access, id);
  await lockQuiz(scope, id);
  const quiz = await requireOwnQuiz(scope, access, id);
  if (quiz.archived) throw new InputError("form", "This quiz is archived.");
  return quiz;
}

/** The questions only. Answers have their own function, so a page for students cannot get them along the way. */
export const loadVariants = (
  { tenantId, tx }: TenantScope,
  quizIds: string[],
) =>
  tx
    .select({
      id: quizVariants.id,
      quizId: quizVariants.quizId,
      label: quizVariants.label,
      questions: quizVariants.questions,
    })
    .from(quizVariants)
    .where(
      and(
        eq(quizVariants.tenantId, tenantId),
        inArray(quizVariants.quizId, quizIds),
      ),
    )
    .orderBy(asc(quizVariants.label));

/** For teachers, and for students of a quiz that has closed. The caller must have checked which. */
export async function loadKeys(
  { tenantId, tx }: TenantScope,
  variantIds: string[],
) {
  if (variantIds.length === 0) return new Map();
  const rows = await tx
    .select({ variantId: quizKeys.variantId, keys: quizKeys.keys })
    .from(quizKeys)
    .where(
      and(
        eq(quizKeys.tenantId, tenantId),
        inArray(quizKeys.variantId, variantIds),
      ),
    );
  return new Map(rows.map((row) => [row.variantId, row.keys]));
}

/** Questions that are still being asked somewhere, so their answers stay hidden everywhere. */
export async function questionsStillAsked(
  { tenantId, tx }: TenantScope,
  now: Date,
): Promise<Set<string>> {
  const rows = await tx
    .select({ questions: quizVariants.questions })
    .from(quizVariants)
    .innerJoin(
      quizzes,
      and(
        eq(quizzes.tenantId, quizVariants.tenantId),
        eq(quizzes.id, quizVariants.quizId),
      ),
    )
    .where(
      and(
        eq(quizVariants.tenantId, tenantId),
        isNotNull(quizzes.publishedAt),
        isNull(quizzes.archivedAt),
        gt(quizzes.closesAt, now),
      ),
    );
  return new Set(rows.flatMap((row) => row.questions.map((one) => one.id)));
}

export type Attempt = {
  id: string;
  quizId: string;
  variantId: string;
  studentId: string;
  studentName: string;
  number: number;
  startedAt: Date | null;
  dueAt: Date | null;
  submittedAt: Date | null;
  reason: string | null;
};
/** Finished by the student, or by the clock. */
export const isFinished = (attempt: Attempt, now: Date) =>
  attempt.submittedAt !== null ||
  (attempt.dueAt !== null && attempt.dueAt <= now);

/** By student name, then the first try first. */
export async function loadAttempts(
  { tenantId, tx }: TenantScope,
  where: { quizId?: string; studentId?: string; id?: string },
): Promise<Attempt[]> {
  const rows = await tx
    .select({ attempt: quizAttempts, name: memberships.name })
    .from(quizAttempts)
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, quizAttempts.tenantId),
        eq(memberships.id, quizAttempts.membershipId),
      ),
    )
    .where(
      and(
        eq(quizAttempts.tenantId, tenantId),
        where.quizId ? eq(quizAttempts.quizId, where.quizId) : undefined,
        where.studentId
          ? eq(quizAttempts.membershipId, where.studentId)
          : undefined,
        where.id ? eq(quizAttempts.id, where.id) : undefined,
      ),
    )
    .orderBy(asc(memberships.name), asc(quizAttempts.number));
  return rows.map(({ attempt, name }) => ({
    id: attempt.id,
    quizId: attempt.quizId,
    variantId: attempt.variantId,
    studentId: attempt.membershipId,
    studentName: name,
    number: attempt.number,
    startedAt: attempt.startedAt,
    dueAt: attempt.dueAt,
    submittedAt: attempt.submittedAt,
    reason: attempt.reason,
  }));
}

/** "attempt:question" finds one answer or mark. */
export const spot = (attemptId: string, questionId: string) =>
  `${attemptId}:${questionId}`;

export async function loadAnswers(
  { tenantId, tx }: TenantScope,
  attemptIds: string[],
) {
  if (attemptIds.length === 0) return new Map();
  const rows = await tx
    .select()
    .from(quizAnswers)
    .where(
      and(
        eq(quizAnswers.tenantId, tenantId),
        inArray(quizAnswers.attemptId, attemptIds),
      ),
    );
  return new Map(
    rows.map((row) => [
      spot(row.attemptId, row.questionId),
      { choice: row.choice, text: row.text },
    ]),
  );
}

/** The newest decision about each open answer. */
export async function loadMarks(
  { tenantId, tx }: TenantScope,
  attemptIds: string[],
) {
  if (attemptIds.length === 0) return new Map();
  const rows = await tx
    .select({
      attemptId: quizMarks.attemptId,
      questionId: quizMarks.questionId,
      version: quizMarks.version,
      result: quizMarks.result,
      comment: quizMarks.comment,
      by: memberships.name,
    })
    .from(quizMarks)
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, quizMarks.tenantId),
        eq(memberships.id, quizMarks.markedByMembershipId),
      ),
    )
    .where(
      and(
        eq(quizMarks.tenantId, tenantId),
        inArray(quizMarks.attemptId, attemptIds),
      ),
    )
    .orderBy(asc(quizMarks.version));
  return new Map(
    rows.map(({ attemptId, questionId, ...mark }) => [
      spot(attemptId, questionId),
      mark,
    ]),
  );
}

export const recordQuiz = (
  scope: TenantScope,
  access: Access,
  change:
    | "created"
    | "published"
    | "changed"
    | "closed"
    | "archived"
    | "attempt_allowed"
    | "marked",
  id: string,
  changedFields: string[] = [],
) =>
  writeAudit(scope, {
    actorMembershipId: access.membershipId,
    action: `quiz.${change}`,
    resourceType: "quiz",
    resourceId: id,
    changedFields,
  });

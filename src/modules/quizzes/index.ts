import { and, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  DIFFICULTIES,
  quizAttempts,
  quizKeys,
  quizMarks,
  quizVariants,
  quizzes,
  RESULTS,
  type AnswerKey,
  type QuizQuestion,
} from "@/db/schema";
import { localTime, momentAt } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import { InputError } from "@/lib/input-error";
import { AccessError, requirePermission, type Access } from "@/modules/access";
import { taughtBatches } from "@/modules/activities/records";
import { loadPlaces } from "@/modules/batches";
import { loadBank, withoutKey } from "./questions";
import {
  isFinished,
  loadAnswers,
  loadAttempts,
  loadKeys,
  loadMarks,
  loadQuizzes,
  loadVariants,
  lockOwnQuiz,
  recordQuiz,
  requireOwnQuiz,
  spot,
  stateAt,
  type Attempt,
  type Quiz,
  type QuizState,
} from "./records";
import {
  byTopic,
  isChoice,
  outcomeOf,
  pickSets,
  tally,
  type Answer,
  type Outcome,
  type Tally,
  type TopicResult,
} from "./results";

export type { Quiz, QuizState } from "./records";

const LABELS = ["A", "B", "C", "D"];

export type QuizSummary = Quiz & { state: QuizState };

/** Everything for the batches this teacher has today, the newest opening time first. */
export async function listQuizzes(
  access: Access,
  now = new Date(),
): Promise<QuizSummary[]> {
  requirePermission(access, "quizzes.manage");
  return getDatabase().withTenant(access.tenantId, async (scope) =>
    (
      await loadQuizzes(scope, {
        batchIds: [...(await taughtBatches(scope, access)).keys()],
      })
    ).map((quiz) => ({ ...quiz, state: stateAt(quiz, now) })),
  );
}

const zone = () => getEnv().TIME_ZONE;
const clock = z.string().transform((text, context) => {
  const moment = momentAt(text, zone());
  if (moment) return moment;
  context.addIssue({ code: "custom", message: "Enter a date and time." });
  return z.NEVER;
});
const quizSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Enter a title.")
      .max(120, "Use at most 120 characters."),
    minutes: z.coerce
      .number("Enter the minutes.")
      .int("Enter whole minutes.")
      .min(1, "Enter at least 1 minute.")
      .max(180, "Use at most 180 minutes."),
    opensAt: clock,
    closesAt: clock,
    sets: z.coerce
      .number("Choose how many.")
      .int()
      .min(1, "Choose how many.")
      .max(LABELS.length, `Use at most ${LABELS.length} sets.`),
    parts: z
      .array(
        z.object({
          topic: z.string().trim().min(1).max(80),
          difficulty: z.enum(DIFFICULTIES),
          open: z.boolean(),
          count: z.number().int().min(0).max(30),
        }),
      )
      .max(100)
      .transform((parts) => parts.filter((part) => part.count > 0))
      .refine((parts) => parts.length > 0, "Choose at least one question.")
      .refine(
        (parts) => parts.reduce((sum, part) => sum + part.count, 0) <= 50,
        "Use at most 50 questions.",
      ),
  })
  .refine((quiz) => quiz.closesAt > quiz.opensAt, {
    path: ["closesAt"],
    message: "It must close after it opens.",
  });
export type QuizInput = z.input<typeof quizSchema>;

/** Copies questions and answers from the bank into the sets of a draft. */
async function fillSets(
  scope: TenantScope,
  quiz: { id: string; courseId: string },
  parts: z.output<typeof quizSchema>["parts"],
  sets: number,
) {
  const { tenantId, tx } = scope;
  const bank = (await loadBank(scope, { courseId: quiz.courseId })).filter(
    (question) => !question.archived,
  );
  const picked = pickSets(bank, parts, sets);
  if ("missing" in picked) {
    const { topic, difficulty, open, count } = picked.missing;
    throw new InputError(
      "parts",
      `${sets} ${sets === 1 ? "set needs" : "sets need"} ${count * sets} ${difficulty} ${open ? "open" : "choice"} questions about "${topic}", and the bank has ${picked.have}. Choose fewer, use fewer sets, or add questions.`,
    );
  }
  for (const [i, set] of picked.sets.entries()) {
    const [variant] = await tx
      .insert(quizVariants)
      .values({
        tenantId,
        quizId: quiz.id,
        label: LABELS[i]!,
        questions: set.map(withoutKey),
      })
      .returning({ id: quizVariants.id });
    await tx.insert(quizKeys).values({
      tenantId,
      variantId: variant!.id,
      keys: Object.fromEntries(set.map((one) => [one.id, one.key])),
    });
  }
}

/** Makes a draft with its sets already picked, so the teacher sees every question before anyone else. */
export async function createQuiz(
  access: Access,
  batchId: string,
  input: QuizInput,
  now = new Date(),
) {
  requirePermission(access, "quizzes.manage");
  const { sets, ...values } = quizSchema.parse(input);
  if (values.closesAt <= now)
    throw new InputError("closesAt", "This time has passed.");
  if (!z.uuid().safeParse(batchId).success)
    throw new InputError("batchId", "Choose a batch.");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    if (!(await taughtBatches(scope, access)).has(batchId))
      throw new AccessError("not_found");
    const [row] = await scope.tx
      .insert(quizzes)
      .values({
        ...values,
        tenantId: scope.tenantId,
        batchId,
        createdByMembershipId: access.membershipId,
      })
      .returning({ id: quizzes.id });
    const quiz = (await loadQuizzes(scope, { ids: [row!.id] }))[0]!;
    await fillSets(scope, quiz, values.parts, sets);
    await recordQuiz(scope, access, "created", quiz.id);
    return quiz.id;
  });
}

const updateQuiz = (
  { tenantId, tx }: TenantScope,
  id: string,
  values: Partial<typeof quizzes.$inferInsert>,
) =>
  tx
    .update(quizzes)
    .set(values)
    .where(and(eq(quizzes.tenantId, tenantId), eq(quizzes.id, id)));

/** Other questions of the same kind, while nobody else has seen it. */
export async function pickAgain(access: Access, id: string) {
  requirePermission(access, "quizzes.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const quiz = await lockOwnQuiz(scope, access, id);
    if (quiz.published)
      throw new InputError("form", "The quiz is published, so it stays.");
    const { length } = await loadVariants(scope, [id]);
    await scope.tx
      .delete(quizVariants)
      .where(
        and(
          eq(quizVariants.tenantId, scope.tenantId),
          eq(quizVariants.quizId, id),
        ),
      );
    await fillSets(scope, quiz, quiz.parts, length);
  });
}

export async function publishQuiz(
  access: Access,
  id: string,
  now = new Date(),
) {
  requirePermission(access, "quizzes.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const quiz = await lockOwnQuiz(scope, access, id);
    if (quiz.published) return;
    if (quiz.closesAt <= now)
      throw new InputError(
        "form",
        "The closing time has passed. Change the times first.",
      );
    await updateQuiz(scope, id, { publishedAt: now });
    await recordQuiz(scope, access, "published", id);
  });
}

const timesSchema = z.object({ opensAt: clock, closesAt: clock });

/** A quiz that has closed stays closed: its answers may have been seen. */
export async function changeTimes(
  access: Access,
  id: string,
  input: z.input<typeof timesSchema>,
  now = new Date(),
) {
  requirePermission(access, "quizzes.manage");
  const { opensAt, closesAt } = timesSchema.parse(input);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const quiz = await lockOwnQuiz(scope, access, id);
    const state = stateAt(quiz, now);
    if (state === "closed")
      throw new InputError(
        "form",
        "This quiz has closed, and students can see its answers. Make a new quiz instead.",
      );
    if (
      state === "open" &&
      localTime(opensAt, zone()) !== localTime(quiz.opensAt, zone())
    )
      throw new InputError("opensAt", "It is open already, so this stays.");
    if (closesAt <= now)
      throw new InputError("closesAt", "This time has passed.");
    if (closesAt <= opensAt)
      throw new InputError("closesAt", "It must close after it opens.");
    await updateQuiz(scope, id, {
      ...(state !== "open" && { opensAt }),
      closesAt,
    });
    await fitAttempts(scope, id, quiz.minutes, closesAt, now);
    await recordQuiz(scope, access, "changed", id, ["opens_at", "closes_at"]);
  });
}

/** Whoever is writing now gets their minutes, but never past the closing time. */
const fitAttempts = (
  { tenantId, tx }: TenantScope,
  quizId: string,
  minutes: number,
  closesAt: Date,
  now: Date,
) =>
  tx
    .update(quizAttempts)
    .set({
      dueAt: sql`least(${quizAttempts.startedAt} + make_interval(mins => ${minutes}), ${closesAt.toISOString()}::timestamptz)`,
    })
    .where(
      and(
        eq(quizAttempts.tenantId, tenantId),
        eq(quizAttempts.quizId, quizId),
        isNotNull(quizAttempts.startedAt),
        isNull(quizAttempts.submittedAt),
        gt(quizAttempts.dueAt, now),
      ),
    );

/** Ends it for everyone at once. What was saved counts. */
export async function closeNow(access: Access, id: string, now = new Date()) {
  requirePermission(access, "quizzes.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const quiz = await lockOwnQuiz(scope, access, id);
    if (stateAt(quiz, now) !== "open")
      throw new InputError("form", "This quiz is not open.");
    await updateQuiz(scope, id, { closesAt: now });
    await fitAttempts(scope, id, quiz.minutes, now, now);
    await recordQuiz(scope, access, "closed", id);
  });
}

/** It leaves the lists. A quiz somebody is writing must be closed first. */
export async function archiveQuiz(
  access: Access,
  id: string,
  now = new Date(),
) {
  requirePermission(access, "quizzes.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const quiz = await lockOwnQuiz(scope, access, id);
    if (stateAt(quiz, now) === "open")
      throw new InputError("form", "Close the quiz first.");
    await updateQuiz(scope, id, { archivedAt: now });
    await recordQuiz(scope, access, "archived", id);
  });
}

export type MarkedAnswer = {
  question: QuizQuestion;
  key: AnswerKey;
  answer: Answer | null;
  outcome: Outcome;
  mark: { version: number; comment: string; by: string } | null;
};
export type AttemptResult = Attempt & {
  set: string;
  finished: boolean;
  answers: MarkedAnswer[];
  counts: Tally;
};
export type FullQuiz = QuizSummary & {
  sets: {
    label: string;
    questions: (QuizQuestion & { key: AnswerKey })[];
  }[];
  /** Everyone in the batch today, and everyone who tried. The first try first. */
  students: { id: string; name: string; attempts: AttemptResult[] }[];
  /** From the last finished try of each student. */
  topics: TopicResult[];
  waiting: number;
};

export async function readQuiz(
  access: Access,
  id: string,
  now = new Date(),
): Promise<FullQuiz> {
  requirePermission(access, "quizzes.manage");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const quiz = await requireOwnQuiz(scope, access, id);
    const variants = await loadVariants(scope, [id]);
    const keys = await loadKeys(
      scope,
      variants.map((variant) => variant.id),
    );
    const attempts = await loadAttempts(scope, { quizId: id });
    const ids = attempts.map((attempt) => attempt.id);
    const answers = await loadAnswers(scope, ids);
    const marks = await loadMarks(scope, ids);
    const results = attempts.map((attempt): AttemptResult => {
      const variant = variants.find((one) => one.id === attempt.variantId)!;
      const marked = variant.questions.map((question): MarkedAnswer => {
        const at = spot(attempt.id, question.id);
        const key = keys.get(variant.id)![question.id]!;
        const [answer, mark] = [answers.get(at), marks.get(at)];
        return {
          question,
          key,
          answer: answer ?? null,
          outcome: outcomeOf(question, key, answer, mark?.result),
          mark: mark ?? null,
        };
      });
      return {
        ...attempt,
        set: variant.label,
        finished: isFinished(attempt, now),
        answers: marked,
        counts: tally(marked.map((one) => one.outcome)),
      };
    });
    const names = new Map(
      (await loadPlaces(scope, "student", (t) => eq(t.batchId, quiz.batchId)))
        .filter((place) => place.when === "now" && !place.personRemoved)
        .map((place) => [place.personId, place.personName]),
    );
    for (const attempt of attempts)
      names.set(attempt.studentId, attempt.studentName);
    const students = [...names]
      .map(([studentId, name]) => ({
        id: studentId,
        name,
        attempts: results.filter((one) => one.studentId === studentId),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const last = students.flatMap(
      (student) => student.attempts.findLast((one) => one.finished) ?? [],
    );
    return {
      ...quiz,
      state: stateAt(quiz, now),
      sets: variants.map((variant) => ({
        label: variant.label,
        questions: variant.questions.map((question) => ({
          ...question,
          key: keys.get(variant.id)![question.id]!,
        })),
      })),
      students,
      topics: byTopic(
        last.flatMap((attempt) =>
          attempt.answers.map(({ question, outcome }) => ({
            topic: question.topic,
            outcome,
          })),
        ),
      ),
      waiting: results
        .filter((attempt) => attempt.finished)
        .reduce((sum, attempt) => sum + attempt.counts.waiting, 0),
    };
  });
}

/** Another try for one student, with another set when there is one, while the quiz is open and answers are hidden. */
export async function allowAttempt(
  access: Access,
  id: string,
  studentId: string,
  reason: string,
  now = new Date(),
) {
  requirePermission(access, "quizzes.manage");
  const why = z
    .string()
    .trim()
    .min(1, "Write why.")
    .max(300, "Use at most 300 characters.")
    .safeParse(reason);
  if (!why.success)
    throw new InputError("reason", why.error.issues[0]!.message);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const quiz = await lockOwnQuiz(scope, access, id);
    if (stateAt(quiz, now) === "closed")
      throw new InputError(
        "form",
        "This quiz has closed, and students can see its answers. Make a new quiz instead.",
      );
    const tries = z.uuid().safeParse(studentId).success
      ? await loadAttempts(scope, { quizId: id, studentId })
      : [];
    const last = tries.at(-1);
    if (!last) throw new AccessError("not_found");
    if (!isFinished(last, now))
      throw new InputError(
        "form",
        "This student can still write. Another try is possible when this one has ended.",
      );
    const variants = await loadVariants(scope, [id]);
    const used = variants.findIndex((one) => one.id === last.variantId);
    await scope.tx.insert(quizAttempts).values({
      tenantId: scope.tenantId,
      quizId: id,
      variantId: variants[(used + 1) % variants.length]!.id,
      membershipId: studentId,
      number: last.number + 1,
      allowedByMembershipId: access.membershipId,
      reason: why.data,
    });
    await recordQuiz(scope, access, "attempt_allowed", id);
  });
}

const markSchema = z.object({
  attemptId: z.uuid(),
  questionId: z.uuid(),
  result: z.enum(RESULTS, "Choose one."),
  comment: z.string().trim().max(500, "Use at most 500 characters."),
  reason: z.string().trim().max(300, "Use at most 300 characters."),
  /** The version the teacher was looking at, 0 for none. */
  seen: z.number().int().min(0),
});
export type MarkInput = z.input<typeof markSchema>;

/** Decides about one open answer. A second decision needs a reason, and the first one stays. */
export async function markAnswer(
  access: Access,
  id: string,
  input: MarkInput,
  now = new Date(),
) {
  requirePermission(access, "quizzes.manage");
  const { attemptId, questionId, result, comment, reason, seen } =
    markSchema.parse(input);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    await lockOwnQuiz(scope, access, id);
    const [attempt] = await loadAttempts(scope, { quizId: id, id: attemptId });
    const variant = (await loadVariants(scope, [id])).find(
      (one) => one.id === attempt?.variantId,
    );
    const question = variant?.questions.find((one) => one.id === questionId);
    const answer = (await loadAnswers(scope, [attemptId])).get(
      spot(attemptId, questionId),
    );
    if (!attempt || !question || !answer) throw new AccessError("not_found");
    if (isChoice(question.kind))
      throw new InputError("form", "WellTalk marks this one by itself.");
    if (!isFinished(attempt, now))
      throw new InputError("form", "The student is still writing.");
    const old = (await loadMarks(scope, [attemptId])).get(
      spot(attemptId, questionId),
    );
    if ((old?.version ?? 0) !== seen)
      throw new InputError(
        "form",
        "Another teacher marked this meanwhile. Open the page again.",
      );
    if (old && !reason) throw new InputError("reason", "Write why.");
    await scope.tx.insert(quizMarks).values({
      tenantId: scope.tenantId,
      attemptId,
      questionId,
      version: seen + 1,
      result,
      comment,
      reason: old ? reason : null,
      markedByMembershipId: access.membershipId,
    });
    await recordQuiz(scope, access, "marked", id);
  });
}

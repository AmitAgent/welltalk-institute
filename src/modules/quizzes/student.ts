import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  quizAnswers,
  quizAttempts,
  type Difficulty,
  type QuestionKind,
} from "@/db/schema";
import { InputError } from "@/lib/input-error";
import {
  AccessError,
  can,
  requirePermission,
  type Access,
} from "@/modules/access";
import { ownBatchIds } from "@/modules/resources/student";
import {
  isFinished,
  loadAnswers,
  loadAttempts,
  loadKeys,
  loadMarks,
  loadQuizzes,
  loadVariants,
  lockQuiz,
  questionsStillAsked,
  spot,
  stateAt,
  type Attempt,
  type Quiz,
} from "./records";
import {
  isChoice,
  outcomeOf,
  tally,
  type Outcome,
  type Tally,
} from "./results";

/**
 * Everything a student may know about a quiz. The right answers are read in one place only, `resultOf`, which runs only
 * after the closing time.
 */
export type OwnQuiz = {
  id: string;
  title: string;
  batchName: string;
  minutes: number;
  opensAt: Date;
  closesAt: Date;
  /**
   * "can_start": open, and there is a try left. "writing": the clock runs. "done": finished, and the quiz is still open
   * for others. "missed": it closed without a try. "results": it has closed.
   */
  state: "upcoming" | "can_start" | "writing" | "done" | "missed" | "results";
};
/** What the student is asked: no topic and no difficulty, because they can hint at the answer. */
export type OwnQuestion = {
  id: string;
  kind: QuestionKind;
  prompt: string;
  choices: string[] | null;
};
export type OwnAnswers = Record<string, string | number>;
export type OwnResult = OwnQuestion & {
  topic: string;
  difficulty: Difficulty;
  answer: string | null;
  outcome: Outcome;
  /** Null while the same question is still open in another quiz. */
  key: { right: string; explanation: string } | null;
  comment: string;
  markedBy: string | null;
};
export type OwnQuizPage = OwnQuiz & {
  writing: {
    attemptId: string;
    leftMs: number;
    questions: OwnQuestion[];
    answers: OwnAnswers;
  } | null;
  results: { counts: Tally; answers: OwnResult[]; tries: number } | null;
};

const asked = ({ id, kind, prompt, choices }: OwnQuestion): OwnQuestion => ({
  id,
  kind,
  prompt,
  choices,
});

function describe(
  quiz: Quiz,
  own: Attempt[],
  now: Date,
  /** False when they tried it and have left the batch since: then nothing new can begin. */
  inBatch: boolean,
): OwnQuiz {
  const last = own.at(-1);
  const state = stateAt(quiz, now);
  return {
    id: quiz.id,
    title: quiz.title,
    batchName: quiz.batchName,
    minutes: quiz.minutes,
    opensAt: quiz.opensAt,
    closesAt: quiz.closesAt,
    state:
      state === "closed"
        ? own.some((attempt) => attempt.startedAt)
          ? "results"
          : "missed"
        : state === "upcoming"
          ? "upcoming"
          : !last?.startedAt
            ? inBatch
              ? "can_start"
              : "done"
            : isFinished(last, now)
              ? "done"
              : "writing",
  };
}

/** Quizzes of the batches they are in today, and every quiz they tried, also from an earlier batch. */
async function loadOwn(scope: TenantScope, access: Access) {
  const attempts = await loadAttempts(scope, {
    studentId: access.membershipId,
  });
  const current = await loadQuizzes(scope, {
    batchIds: await ownBatchIds(scope, access),
  });
  const tried = await loadQuizzes(scope, {
    ids: [...new Set(attempts.map((attempt) => attempt.quizId))].filter(
      (id) => !current.some((quiz) => quiz.id === id),
    ),
  });
  return {
    attempts,
    current: new Set(current.map((quiz) => quiz.id)),
    quizzes: [...current, ...tried].filter(
      (quiz) => quiz.published && !quiz.archived,
    ),
  };
}

/** Quizzes that wait for this student now, in a batch they are still in. */
export async function loadOpenQuizzes(
  scope: TenantScope,
  access: Access,
  now: Date,
): Promise<OwnQuiz[]> {
  const { quizzes, attempts, current } = await loadOwn(scope, access);
  return quizzes
    .filter((quiz) => current.has(quiz.id))
    .map((quiz) =>
      describe(
        quiz,
        attempts.filter((attempt) => attempt.quizId === quiz.id),
        now,
        true,
      ),
    )
    .filter(({ state }) => state === "can_start" || state === "writing");
}

export async function listOwnQuizzes(
  access: Access,
  now = new Date(),
): Promise<OwnQuiz[]> {
  requirePermission(access, "quizzes.take");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const { quizzes, attempts, current } = await loadOwn(scope, access);
    return quizzes.map((quiz) =>
      describe(
        quiz,
        attempts.filter((attempt) => attempt.quizId === quiz.id),
        now,
        current.has(quiz.id),
      ),
    );
  });
}

async function resultOf(
  scope: TenantScope,
  quiz: Quiz,
  own: Attempt[],
  now: Date,
): Promise<OwnQuizPage["results"]> {
  // Said again here, right before the answers are read.
  if (now < quiz.closesAt) return null;
  const last = own.findLast((attempt) => attempt.startedAt);
  if (!last) return null;
  const variant = (await loadVariants(scope, [quiz.id])).find(
    (one) => one.id === last.variantId,
  )!;
  const keys = (await loadKeys(scope, [variant.id])).get(variant.id)!;
  const hidden = await questionsStillAsked(scope, now);
  const answers = await loadAnswers(scope, [last.id]);
  const marks = await loadMarks(scope, [last.id]);
  const results = variant.questions.map((question): OwnResult => {
    const key = keys[question.id]!;
    const answer = answers.get(spot(last.id, question.id));
    const mark = marks.get(spot(last.id, question.id));
    const wait = hidden.has(question.id);
    return {
      ...asked(question),
      topic: question.topic,
      difficulty: question.difficulty,
      answer: isChoice(question.kind)
        ? (question.choices![answer?.choice ?? -1] ?? null)
        : (answer?.text ?? null),
      // "Right" or "wrong" would give the answer away too, and so can a teacher's comment.
      outcome: wait
        ? "waiting"
        : outcomeOf(question, key, answer, mark?.result),
      key: wait
        ? null
        : {
            right:
              key.correct === null
                ? key.example
                : question.choices![key.correct]!,
            explanation: key.explanation,
          },
      comment: wait ? "" : (mark?.comment ?? ""),
      markedBy: wait ? null : (mark?.by ?? null),
    };
  });
  return {
    counts: tally(results.map((result) => result.outcome)),
    answers: results,
    tries: own.filter((attempt) => attempt.startedAt).length,
  };
}

export type ClosedResult = {
  quizId: string;
  title: string;
  at: Date;
  counts: Tally;
  answers: Pick<OwnResult, "topic" | "difficulty" | "outcome">[];
};
/** One student's results in quizzes that have closed, the newest first. For the growth profile. */
export async function loadClosedResults(
  scope: TenantScope,
  studentId: string,
  now = new Date(),
): Promise<ClosedResult[]> {
  const attempts = await loadAttempts(scope, { studentId });
  const quizzes = (
    await loadQuizzes(scope, {
      ids: [...new Set(attempts.map((attempt) => attempt.quizId))],
    })
  ).filter((quiz) => stateAt(quiz, now) === "closed" && !quiz.archived);
  const results: ClosedResult[] = [];
  for (const quiz of quizzes) {
    const own = attempts.filter((attempt) => attempt.quizId === quiz.id);
    const result = await resultOf(scope, quiz, own, now);
    if (!result) continue;
    results.push({
      quizId: quiz.id,
      title: quiz.title,
      at: own.findLast((attempt) => attempt.startedAt)!.startedAt!,
      counts: result.counts,
      answers: result.answers.map(({ topic, difficulty, outcome }) => ({
        topic,
        difficulty,
        outcome,
      })),
    });
  }
  return results.sort((a, b) => b.at.getTime() - a.at.getTime());
}

export async function readOwnQuiz(
  access: Access,
  id: string,
  now = new Date(),
): Promise<OwnQuizPage> {
  if (!can(access, "quizzes.take")) throw new AccessError("not_found");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const { quizzes, attempts, current } = await loadOwn(scope, access);
    const quiz = quizzes.find((one) => one.id === id);
    if (!quiz) throw new AccessError("not_found");
    const own = attempts.filter((attempt) => attempt.quizId === id);
    const about = describe(quiz, own, now, current.has(id));
    if (about.state === "results")
      return {
        ...about,
        writing: null,
        results: await resultOf(scope, quiz, own, now),
      };
    if (about.state !== "writing")
      return { ...about, writing: null, results: null };
    const attempt = own.at(-1)!;
    const variant = (await loadVariants(scope, [id])).find(
      (one) => one.id === attempt.variantId,
    )!;
    const answers = await loadAnswers(scope, [attempt.id]);
    return {
      ...about,
      writing: {
        attemptId: attempt.id,
        leftMs: attempt.dueAt!.getTime() - now.getTime(),
        questions: variant.questions.map(asked),
        answers: Object.fromEntries(
          variant.questions.flatMap((question) => {
            const answer = answers.get(spot(attempt.id, question.id));
            return answer ? [[question.id, answer.choice ?? answer.text]] : [];
          }),
        ),
      },
      results: null,
    };
  });
}

/** Starts the clock. Pressed twice, or on two devices, it is the same try. */
export async function startQuiz(access: Access, id: string, now = new Date()) {
  requirePermission(access, "quizzes.take");
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const { tenantId, tx } = scope;
    await lockQuiz(scope, id);
    const { quizzes, attempts, current } = await loadOwn(scope, access);
    const quiz = quizzes.find((one) => one.id === id);
    if (!quiz || !current.has(id)) throw new AccessError("not_found");
    const own = attempts.filter((attempt) => attempt.quizId === id);
    const { state } = describe(quiz, own, now, true);
    if (state === "writing") return;
    if (state === "upcoming")
      throw new InputError("form", "This quiz is not open yet.");
    if (state === "done")
      throw new InputError("form", "You have already done this quiz.");
    if (state !== "can_start")
      throw new InputError("form", "This quiz has closed.");
    const times = {
      startedAt: now,
      dueAt: new Date(
        Math.min(
          now.getTime() + quiz.minutes * 60_000,
          quiz.closesAt.getTime(),
        ),
      ),
    };
    const allowed = own.at(-1);
    if (allowed) {
      await tx
        .update(quizAttempts)
        .set(times)
        .where(
          and(
            eq(quizAttempts.tenantId, tenantId),
            eq(quizAttempts.id, allowed.id),
          ),
        );
      return;
    }
    const variants = await loadVariants(scope, [id]);
    // One set after the other, so every set is used about equally often.
    const [first] = await tx
      .select({ n: count() })
      .from(quizAttempts)
      .where(
        and(
          eq(quizAttempts.tenantId, tenantId),
          eq(quizAttempts.quizId, id),
          eq(quizAttempts.number, 1),
        ),
      );
    await tx.insert(quizAttempts).values({
      tenantId,
      quizId: id,
      variantId: variants[first!.n % variants.length]!.id,
      membershipId: access.membershipId,
      number: 1,
      ...times,
    });
  });
}

/** Their own try, held so that saving and handing in wait for each other. */
async function lockAttempt(scope: TenantScope, access: Access, id: string) {
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
  const { tenantId, tx } = scope;
  await tx
    .select({ id: quizAttempts.id })
    .from(quizAttempts)
    .where(
      and(
        eq(quizAttempts.tenantId, tenantId),
        eq(quizAttempts.id, id),
        eq(quizAttempts.membershipId, access.membershipId),
      ),
    )
    .for("update");
  const [attempt] = await loadAttempts(scope, {
    id,
    studentId: access.membershipId,
  });
  if (!attempt?.startedAt) throw new AccessError("not_found");
  return attempt;
}

const answerSchema = z.object({
  questionId: z.uuid(),
  answer: z.union([z.number().int().min(0), z.string().max(2000)]),
});

/** "late": the time was over, or it was handed in. The answer says nothing about right or wrong. */
export async function saveAnswer(
  access: Access,
  attemptId: string,
  input: z.input<typeof answerSchema>,
  now = new Date(),
): Promise<"saved" | "late"> {
  requirePermission(access, "quizzes.take");
  const { questionId, answer } = answerSchema.parse(input);
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const attempt = await lockAttempt(scope, access, attemptId);
    if (isFinished(attempt, now)) return "late";
    const question = (await loadVariants(scope, [attempt.quizId]))
      .find((one) => one.id === attempt.variantId)!
      .questions.find((one) => one.id === questionId);
    if (!question) throw new AccessError("not_found");
    const value =
      typeof answer === "number"
        ? { choice: answer, text: null }
        : { choice: null, text: answer.replaceAll("\u0000", "") };
    if (isChoice(question.kind) !== (value.choice !== null))
      throw new InputError("form", "This answer does not fit the question.");
    if (value.choice !== null && value.choice >= question.choices!.length)
      throw new InputError("form", "This answer does not fit the question.");
    await scope.tx
      .insert(quizAnswers)
      .values({
        tenantId: scope.tenantId,
        attemptId,
        questionId,
        ...value,
        savedAt: now,
      })
      .onConflictDoUpdate({
        target: [
          quizAnswers.tenantId,
          quizAnswers.attemptId,
          quizAnswers.questionId,
        ],
        set: { ...value, savedAt: now },
      });
    return "saved";
  });
}

export async function submitQuiz(
  access: Access,
  attemptId: string,
  now = new Date(),
) {
  requirePermission(access, "quizzes.take");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const attempt = await lockAttempt(scope, access, attemptId);
    // After the time it has ended by itself.
    if (isFinished(attempt, now)) return;
    await scope.tx
      .update(quizAttempts)
      .set({ submittedAt: now })
      .where(
        and(
          eq(quizAttempts.tenantId, scope.tenantId),
          eq(quizAttempts.id, attemptId),
        ),
      );
  });
}

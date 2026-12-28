import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  batches,
  courses,
  DIFFICULTIES,
  QUESTION_KINDS,
  questionKeys,
  questions,
  quizVariants,
  type AnswerKey,
  type QuizQuestion,
} from "@/db/schema";
import { InputError } from "@/lib/input-error";
import { AccessError, requirePermission, type Access } from "@/modules/access";
import { taughtBatches } from "@/modules/activities/records";
import { writeAudit } from "@/modules/audit";
import { isChoice, sameTopic, type BankQuestion } from "./results";

/** The courses of the batches this person teaches today. Their question banks are shared by all teachers of the course. */
export async function taughtCourses(
  scope: TenantScope,
  access: Access,
): Promise<Map<string, string>> {
  const ids = [...(await taughtBatches(scope, access)).keys()];
  if (ids.length === 0) return new Map();
  const rows = await scope.tx
    .selectDistinct({ id: courses.id, name: courses.name })
    .from(batches)
    .innerJoin(
      courses,
      and(
        eq(courses.tenantId, batches.tenantId),
        eq(courses.id, batches.courseId),
      ),
    )
    .where(and(eq(batches.tenantId, scope.tenantId), inArray(batches.id, ids)))
    .orderBy(asc(courses.name));
  return new Map(rows.map((row) => [row.id, row.name]));
}

export type Question = BankQuestion & { archived: boolean };

export async function loadBank(
  { tenantId, tx }: TenantScope,
  where: { courseId: string } | { id: string },
): Promise<Question[]> {
  const rows = await tx
    .select({ question: questions, key: questionKeys.key })
    .from(questions)
    .innerJoin(
      questionKeys,
      and(
        eq(questionKeys.tenantId, questions.tenantId),
        eq(questionKeys.questionId, questions.id),
      ),
    )
    .where(
      and(
        eq(questions.tenantId, tenantId),
        "id" in where
          ? eq(questions.id, where.id)
          : eq(questions.courseId, where.courseId),
      ),
    )
    .orderBy(asc(questions.topic), asc(questions.createdAt));
  const sets = await tx
    .select({ quizId: quizVariants.quizId, questions: quizVariants.questions })
    .from(quizVariants)
    .where(eq(quizVariants.tenantId, tenantId));
  const uses = new Map<string, Set<string>>();
  for (const set of sets)
    for (const { id } of set.questions)
      uses.set(id, (uses.get(id) ?? new Set()).add(set.quizId));
  return rows.map(({ question, key }) => ({
    id: question.id,
    kind: question.kind,
    topic: question.topic,
    difficulty: question.difficulty,
    prompt: question.prompt,
    choices: question.choices,
    key,
    uses: uses.get(question.id)?.size ?? 0,
    archived: question.archivedAt !== null,
  }));
}

export type Bank = {
  courses: { id: string; name: string }[];
  course: { id: string; name: string } | null;
  questions: Question[];
};

/** The bank of one course, or of the first when none is named. */
export async function readBank(
  access: Access,
  courseId?: string,
): Promise<Bank> {
  requirePermission(access, "quizzes.manage");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const taught = [...(await taughtCourses(scope, access))].map(
      ([id, name]) => ({ id, name }),
    );
    const course = courseId
      ? taught.find((one) => one.id === courseId)
      : (taught[0] ?? null);
    if (course === undefined) throw new AccessError("not_found");
    return {
      courses: taught,
      course,
      questions: course ? await loadBank(scope, { courseId: course.id }) : [],
    };
  });
}

/** The bank a quiz for this batch is picked from. */
export async function readBankOfBatch(access: Access, batchId: string) {
  requirePermission(access, "quizzes.manage");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    if (!(await taughtBatches(scope, access)).has(batchId))
      throw new AccessError("not_found");
    const [row] = await scope.tx
      .select({ courseId: batches.courseId })
      .from(batches)
      .where(
        and(eq(batches.tenantId, scope.tenantId), eq(batches.id, batchId)),
      );
    const { courseId } = row!;
    return { courseId, questions: await loadBank(scope, { courseId }) };
  });
}

/** Also tells the course, for a teacher of that course only. */
async function requireQuestion(scope: TenantScope, access: Access, id: string) {
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
  const [row] = await scope.tx
    .select({ courseId: questions.courseId, archivedAt: questions.archivedAt })
    .from(questions)
    .where(and(eq(questions.tenantId, scope.tenantId), eq(questions.id, id)));
  if (!row || !(await taughtCourses(scope, access)).has(row.courseId))
    throw new AccessError("not_found");
  return row;
}

export async function readQuestion(access: Access, id: string) {
  requirePermission(access, "quizzes.manage");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const { courseId } = await requireQuestion(scope, access, id);
    return { ...(await loadBank(scope, { id }))[0]!, courseId };
  });
}

const line = (max: number, missing?: string) => {
  const text = z.string().trim().max(max, `Use at most ${max} characters.`);
  return missing ? text.min(1, missing) : text;
};
const questionSchema = z
  .object({
    kind: z.enum(QUESTION_KINDS, "Choose one."),
    topic: line(80, "Enter the topic."),
    difficulty: z.enum(DIFFICULTIES, "Choose one."),
    prompt: line(1000, "Enter the question."),
    /** Empty ones are left out. */
    choices: z.array(line(200)).max(6),
    /** The place of the right one in that list. Null for an open question, or when none was marked. */
    correct: z.number().int().min(0).max(5).nullable(),
    example: line(1000),
    explanation: line(1000),
  })
  .transform((input, context) => {
    const { kind, topic, difficulty, prompt, example, explanation } = input;
    const base = { kind, topic, difficulty, prompt };
    const stop = (field: string, message: string) => {
      context.addIssue({ code: "custom", path: [field], message });
      return z.NEVER;
    };
    if (!isChoice(kind))
      return {
        question: { ...base, choices: null as string[] | null },
        key: { correct: null as number | null, example, explanation },
      };
    const all = kind === "true_false" ? ["True", "False"] : input.choices;
    const right = input.correct === null ? undefined : all[input.correct];
    const choices = all.filter(Boolean);
    if (choices.length < 2) return stop("choices", "Enter at least 2 choices.");
    if (new Set(choices.map((c) => c.toLowerCase())).size < choices.length)
      return stop("choices", "Two choices are the same.");
    if (!right) return stop("correct", "Mark the right answer.");
    return {
      question: { ...base, choices: choices as string[] | null },
      key: {
        correct: choices.indexOf(right) as number | null,
        example: "",
        explanation,
      },
    };
  });
export type QuestionInput = z.input<typeof questionSchema>;

const record = (
  scope: TenantScope,
  access: Access,
  change: "created" | "changed" | "archived" | "restored",
  id: string,
) =>
  writeAudit(scope, {
    actorMembershipId: access.membershipId,
    action: `question.${change}`,
    resourceType: "question",
    resourceId: id,
  });

/** "polite requests" and "Polite requests" are one topic, written as it was written first. */
async function knownTopic(scope: TenantScope, courseId: string, topic: string) {
  const known = await scope.tx
    .selectDistinct({ topic: questions.topic })
    .from(questions)
    .where(
      and(
        eq(questions.tenantId, scope.tenantId),
        eq(questions.courseId, courseId),
      ),
    );
  return known.find((one) => sameTopic(one.topic, topic))?.topic ?? topic;
}

export async function addQuestion(
  access: Access,
  courseId: string,
  input: QuestionInput,
) {
  requirePermission(access, "quizzes.manage");
  const { question, key } = questionSchema.parse(input);
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    if (!(await taughtCourses(scope, access)).has(courseId))
      throw new AccessError("not_found");
    const [row] = await scope.tx
      .insert(questions)
      .values({
        ...question,
        tenantId: scope.tenantId,
        courseId,
        topic: await knownTopic(scope, courseId, question.topic),
        createdByMembershipId: access.membershipId,
      })
      .returning({ id: questions.id });
    await scope.tx
      .insert(questionKeys)
      .values({ tenantId: scope.tenantId, questionId: row!.id, key });
    await record(scope, access, "created", row!.id);
    return row!.id;
  });
}

/** Quizzes that were made already keep the words they were made with. */
export async function changeQuestion(
  access: Access,
  id: string,
  input: QuestionInput,
) {
  requirePermission(access, "quizzes.manage");
  const { question, key } = questionSchema.parse(input);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const { courseId, archivedAt } = await requireQuestion(scope, access, id);
    if (archivedAt) throw new InputError("form", "This question is archived.");
    const { tenantId, tx } = scope;
    await tx
      .update(questions)
      .set({
        ...question,
        topic: await knownTopic(scope, courseId, question.topic),
      })
      .where(and(eq(questions.tenantId, tenantId), eq(questions.id, id)));
    await tx
      .update(questionKeys)
      .set({ key })
      .where(
        and(
          eq(questionKeys.tenantId, tenantId),
          eq(questionKeys.questionId, id),
        ),
      );
    await record(scope, access, "changed", id);
  });
}

export async function archiveQuestion(
  access: Access,
  id: string,
  archived: boolean,
) {
  requirePermission(access, "quizzes.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const { archivedAt } = await requireQuestion(scope, access, id);
    if (!!archivedAt === archived) return;
    await scope.tx
      .update(questions)
      .set({ archivedAt: archived ? new Date() : null })
      .where(and(eq(questions.tenantId, scope.tenantId), eq(questions.id, id)));
    await record(scope, access, archived ? "archived" : "restored", id);
  });
}

export const withoutKey = ({
  id,
  kind,
  topic,
  difficulty,
  prompt,
  choices,
}: QuizQuestion): QuizQuestion => ({
  id,
  kind,
  topic,
  difficulty,
  prompt,
  choices,
});
export type { AnswerKey, QuizQuestion };

import { and, eq } from "drizzle-orm";
import { getDatabase } from "@/db";
import { batches } from "@/db/schema";
import { localTime } from "@/lib/dates";
import type { Access } from "@/modules/access";
import {
  createQuiz,
  publishQuiz,
  readQuiz,
  type QuizInput,
} from "@/modules/quizzes";
import { addQuestion, type QuestionInput } from "@/modules/quizzes/questions";
import type { Class } from "./class";

/** Words that must never reach a student before the quiz closes. */
export const SECRET = {
  explanation: "SECRET-EXPLANATION",
  example: "SECRET-EXAMPLE",
};
export const MINUTE = 60_000;
export const later = (minutes: number, from = new Date()) =>
  new Date(from.getTime() + minutes * MINUTE);

export const mcq = (over: Partial<QuestionInput> = {}): QuestionInput => ({
  kind: "mcq",
  topic: "Polite requests",
  difficulty: "easy",
  prompt: "Which one is polite?",
  choices: ["Give me", "Could you", "Hey"],
  correct: 1,
  example: "",
  explanation: SECRET.explanation,
  ...over,
});
export const open = (over: Partial<QuestionInput> = {}): QuestionInput =>
  mcq({
    kind: "short_answer",
    prompt: "Ask for a pen politely.",
    choices: [],
    correct: null,
    example: SECRET.example,
    ...over,
  });

export async function courseOf(teacher: Access, batchId: string) {
  const [row] = await getDatabase().withTenant(
    teacher.tenantId,
    ({ tenantId, tx }) =>
      tx
        .select({ id: batches.courseId })
        .from(batches)
        .where(and(eq(batches.tenantId, tenantId), eq(batches.id, batchId))),
  );
  return row!.id;
}

/** Four choice and two open questions, so that two sets fit. */
export async function fillBank(group: Class) {
  const courseId = await courseOf(group.teacher, group.batchId);
  for (let i = 0; i < 4; i++)
    await addQuestion(
      group.teacher,
      courseId,
      mcq({ prompt: `Which one is polite? (${i})` }),
    );
  for (let i = 0; i < 2; i++)
    await addQuestion(
      group.teacher,
      courseId,
      open({ prompt: `Ask politely. (${i})` }),
    );
  return courseId;
}

const TIME_ZONE = "Asia/Kolkata";
export const clock = (moment: Date) => localTime(moment, TIME_ZONE);
/** Open since a minute ago, for five minutes of writing, closing in an hour. */
export const quizInput = (over: Partial<QuizInput> = {}): QuizInput => ({
  title: "Start of class",
  minutes: 5,
  opensAt: clock(later(-1)),
  closesAt: clock(later(60)),
  sets: 2,
  parts: [
    { topic: "Polite requests", difficulty: "easy", open: false, count: 2 },
    { topic: "Polite requests", difficulty: "easy", open: true, count: 1 },
  ],
  ...over,
});
export async function publishedQuiz(
  group: Class,
  over: Partial<QuizInput> = {},
) {
  const id = await createQuiz(group.teacher, group.batchId, quizInput(over));
  await publishQuiz(group.teacher, id);
  return readQuiz(group.teacher, id);
}

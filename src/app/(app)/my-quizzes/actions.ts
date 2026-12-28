"use server";

import { refresh } from "next/cache";
import { requireAccess } from "@/app/access";
import { toErrors, type Errors } from "@/app/form-state";
import { saveAnswer, startQuiz, submitQuiz } from "@/modules/quizzes/student";

export async function startQuizAction(id: string): Promise<Errors> {
  const access = await requireAccess();
  try {
    await startQuiz(access, String(id));
  } catch (error) {
    return toErrors(error);
  }
  refresh();
  return {};
}

/** Says only whether it was saved. */
export async function saveAnswerAction(
  attemptId: string,
  questionId: string,
  answer: string | number,
): Promise<"saved" | "late" | "refused"> {
  const access = await requireAccess();
  try {
    return await saveAnswer(access, String(attemptId), { questionId, answer });
  } catch (error) {
    toErrors(error);
    return "refused";
  }
}

export async function submitQuizAction(attemptId: string): Promise<Errors> {
  const access = await requireAccess();
  try {
    await submitQuiz(access, String(attemptId));
  } catch (error) {
    return toErrors(error);
  }
  refresh();
  return {};
}

"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireAccess } from "@/app/access";
import { toErrors, type Errors } from "@/app/form-state";
import type { Access } from "@/modules/access";
import {
  allowAttempt,
  archiveQuiz,
  changeTimes,
  closeNow,
  createQuiz,
  markAnswer,
  pickAgain,
  publishQuiz,
  type MarkInput,
  type QuizInput,
} from "@/modules/quizzes";
import { addOral, withdrawOral, type OralInput } from "@/modules/quizzes/oral";
import {
  addQuestion,
  archiveQuestion,
  changeQuestion,
  type QuestionInput,
} from "@/modules/quizzes/questions";

async function run(
  work: (access: Access) => Promise<unknown>,
): Promise<Errors> {
  const access = await requireAccess();
  try {
    await work(access);
  } catch (error) {
    return toErrors(error);
  }
  refresh();
  return {};
}

export async function createQuizAction(batchId: string, input: QuizInput) {
  const access = await requireAccess();
  let id: string;
  try {
    id = await createQuiz(access, String(batchId), input);
  } catch (error) {
    return toErrors(error);
  }
  redirect(`/quizzes/${id}`);
}
export async function pickAgainAction(id: string) {
  return run((access) => pickAgain(access, String(id)));
}
export async function publishQuizAction(id: string) {
  return run((access) => publishQuiz(access, String(id)));
}
export async function changeTimesAction(
  id: string,
  times: { opensAt: string; closesAt: string },
) {
  return run((access) => changeTimes(access, String(id), times));
}
export async function closeQuizAction(id: string) {
  return run((access) => closeNow(access, String(id)));
}
export async function archiveQuizAction(id: string) {
  const errors = await run((access) => archiveQuiz(access, String(id)));
  if (Object.keys(errors).length === 0) redirect("/quizzes");
  return errors;
}
export async function allowAttemptAction(
  id: string,
  studentId: string,
  reason: string,
) {
  return run((access) =>
    allowAttempt(access, String(id), String(studentId), String(reason)),
  );
}
export async function markAnswerAction(id: string, input: MarkInput) {
  return run((access) => markAnswer(access, String(id), input));
}

export async function saveQuestionAction(
  where: { courseId: string } | { id: string },
  input: QuestionInput,
  /** Stay and write the next one. */
  another = false,
) {
  const access = await requireAccess();
  let { courseId } = where as { courseId?: string };
  try {
    if ("id" in where) {
      await changeQuestion(access, String(where.id), input);
      courseId = undefined;
    } else await addQuestion(access, String(where.courseId), input);
  } catch (error) {
    return toErrors(error);
  }
  if (another) return {};
  redirect(
    courseId ? `/quizzes/questions?course=${courseId}` : "/quizzes/questions",
  );
}
export async function archiveQuestionAction(id: string, archived: boolean) {
  return run((access) =>
    archiveQuestion(access, String(id), archived === true),
  );
}

export async function addOralAction(batchId: string, input: OralInput) {
  return run((access) => addOral(access, String(batchId), input));
}
export async function withdrawOralAction(
  batchId: string,
  id: string,
  reason: string,
) {
  return run((access) =>
    withdrawOral(access, String(batchId), String(id), String(reason)),
  );
}

"use server";

import { refresh } from "next/cache";
import { requireAccess } from "@/app/access";
import { toErrors, type Errors } from "@/app/form-state";
import {
  askPracticeFeedback,
  previewPracticeForAi,
} from "@/modules/practice-ai";
import { handInPractice, type HandInInput } from "@/modules/practice/student";

export async function handInAction(
  id: string,
  input: HandInInput,
): Promise<Errors> {
  const access = await requireAccess();
  try {
    await handInPractice(access, String(id), input);
  } catch (error) {
    return toErrors(error);
  }
  return {};
}

export async function previewAiAction(
  attemptId: string,
): Promise<{ text?: string; errors?: Errors }> {
  const access = await requireAccess();
  try {
    return await previewPracticeForAi(access, String(attemptId));
  } catch (error) {
    return { errors: toErrors(error) };
  }
}

export async function askAiAction(
  attemptId: string,
  text: string,
): Promise<Errors> {
  const access = await requireAccess();
  try {
    await askPracticeFeedback(access, String(attemptId), String(text));
  } catch (error) {
    return toErrors(error);
  }
  refresh();
  return {};
}

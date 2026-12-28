"use server";

import { refresh } from "next/cache";
import { requireAccess } from "@/app/access";
import { toErrors, type Errors } from "@/app/form-state";
import type { Access } from "@/modules/access";
import {
  draftWithAi,
  previewForAi,
  type Confirmed,
} from "@/modules/evaluations/ai-draft";
import {
  approveAndShare,
  rejectDraft,
  saveFeedbackDraft,
  type FeedbackInput,
} from "@/modules/evaluations/feedback";

async function run(work: (access: Access) => Promise<void>): Promise<Errors> {
  const access = await requireAccess();
  try {
    await work(access);
  } catch (error) {
    return toErrors(error);
  }
  refresh();
  return {};
}

export async function saveDraftAction(id: string, input: FeedbackInput) {
  return run((access) => saveFeedbackDraft(access, String(id), input));
}
export async function shareAction(id: string, input: FeedbackInput) {
  return run((access) => approveAndShare(access, String(id), input));
}
export async function rejectAction(id: string, versionId: string) {
  return run((access) => rejectDraft(access, String(id), versionId));
}

/** The text as it would be sent, for the teacher to check. Sends nothing. */
export async function previewAiAction(
  id: string,
): Promise<{ text?: string; errors?: Errors }> {
  const access = await requireAccess();
  try {
    return await previewForAi(access, String(id));
  } catch (error) {
    return { errors: toErrors(error) };
  }
}

/** Does not draw the page again: the teacher may have started to write meanwhile, and that must not disappear. */
export async function askAiAction(
  id: string,
  confirmed: Confirmed,
): Promise<Errors> {
  const access = await requireAccess();
  try {
    await draftWithAi(access, String(id), confirmed);
  } catch (error) {
    return toErrors(error);
  }
  return {};
}

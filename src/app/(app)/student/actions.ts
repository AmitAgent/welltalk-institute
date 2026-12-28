"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireAccess } from "@/app/access";
import { markFeedbackOpened } from "@/modules/evaluations/student";

const idsSchema = z.array(z.uuid()).max(50);

export async function markOpenedAction(shareIds: string[]) {
  const access = await requireAccess("feedback.read_own");
  const ids = idsSchema.safeParse(shareIds);
  if (!ids.success) return;
  await markFeedbackOpened(access, ids.data);
  // So the home page is right when they go back.
  refresh();
}

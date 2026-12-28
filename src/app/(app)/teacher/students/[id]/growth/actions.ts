"use server";

import { refresh } from "next/cache";
import { requireAccess } from "@/app/access";
import { toErrors, type Errors } from "@/app/form-state";
import { changeStep, type StepChangeInput } from "@/modules/growth";

export async function changeStepAction(
  studentId: string,
  key: string,
  input: StepChangeInput,
): Promise<Errors> {
  const access = await requireAccess();
  try {
    await changeStep(access, String(studentId), String(key), input);
  } catch (error) {
    return toErrors(error);
  }
  refresh();
  return {};
}

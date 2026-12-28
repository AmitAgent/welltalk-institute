"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireAccess } from "@/app/access";
import {
  toErrors,
  valuesOf,
  type Errors,
  type FormState,
} from "@/app/form-state";
import {
  archiveActivity,
  changeActivity,
  createActivity,
  deleteActivity,
  savePeople,
  setActivityStatus,
  updateList,
  type ActivityInput,
  type ActivityStatus,
  type PeopleInput,
} from "@/modules/activities";

const FIELDS = [
  "batchId",
  "title",
  "type",
  "heldOn",
  "instructions",
  "mode",
  "criteria",
  "maxMark",
  "showMarks",
] as const;

export async function saveActivityAction(
  id: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const access = await requireAccess();
  const values = valuesOf(form, FIELDS);
  const { batchId, ...input } = values as unknown as ActivityInput & {
    batchId: string;
  };
  let saved = id && String(id);
  try {
    if (saved) await changeActivity(access, saved, input);
    else saved = await createActivity(access, batchId, input);
  } catch (error) {
    return { errors: toErrors(error), values };
  }
  redirect(`/activities/${saved}`);
}

/** For buttons: a problem is shown above the button, and the page is drawn again when it worked. */
async function run(work: () => Promise<void>): Promise<Errors> {
  try {
    await work();
  } catch (error) {
    return toErrors(error);
  }
  refresh();
  return {};
}

export async function statusAction(id: string, status: ActivityStatus) {
  const access = await requireAccess();
  return run(() => setActivityStatus(access, String(id), status));
}

export async function updateListAction(id: string) {
  const access = await requireAccess();
  return run(() => updateList(access, String(id)));
}

export async function archiveActivityAction(id: string, archived: boolean) {
  const access = await requireAccess();
  return run(() => archiveActivity(access, String(id), archived === true));
}

export async function deleteActivityAction(id: string): Promise<Errors> {
  const access = await requireAccess();
  try {
    await deleteActivity(access, String(id));
  } catch (error) {
    return toErrors(error);
  }
  redirect("/activities");
}

export async function savePeopleAction(
  id: string,
  input: PeopleInput,
): Promise<Errors> {
  const access = await requireAccess();
  try {
    await savePeople(access, String(id), input);
  } catch (error) {
    return toErrors(error);
  }
  redirect(`/activities/${String(id)}`);
}

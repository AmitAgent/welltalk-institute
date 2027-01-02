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
  addPlaces,
  archiveBatch,
  archiveCourse,
  changeBatch,
  changeCourse,
  changePlaceDates,
  changeStudentView,
  createBatch,
  createCourse,
  endPlace,
  moveStudent,
  type PlaceKind,
  type StudentViewInput,
} from "@/modules/batches";

/** The browser sends these, so they are checked before use. */
const kindOf = (value: unknown): PlaceKind =>
  value === "teacher" ? "teacher" : "student";

export async function saveCourseAction(
  id: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const access = await requireAccess();
  const values = valuesOf(form, ["name"]);
  try {
    const input = { name: values.name! };
    if (id) await changeCourse(access, String(id), input);
    else await createCourse(access, input);
  } catch (error) {
    return { errors: toErrors(error), values };
  }
  redirect("/batches");
}

export async function saveBatchAction(
  id: string | null,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const access = await requireAccess();
  const values = valuesOf(form, ["courseId", "name", "startsOn", "endsOn"]);
  let saved = id && String(id);
  try {
    const input = {
      courseId: values.courseId!,
      name: values.name!,
      startsOn: values.startsOn!,
      endsOn: values.endsOn!,
    };
    if (saved) await changeBatch(access, saved, input);
    else saved = await createBatch(access, input);
  } catch (error) {
    return { errors: toErrors(error), values };
  }
  redirect(`/batches/${saved}`);
}

export async function saveStudentViewAction(
  id: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const access = await requireAccess();
  const values = valuesOf(form, ["showMarks", "groupFeedback"]);
  try {
    await changeStudentView(
      access,
      String(id),
      values as unknown as StudentViewInput,
    );
  } catch (error) {
    return { errors: toErrors(error), values };
  }
  redirect(`/batches/${String(id)}`);
}

export async function archiveAction(
  what: "course" | "batch",
  id: string,
  archived: boolean,
): Promise<Errors> {
  const access = await requireAccess();
  try {
    await (what === "course" ? archiveCourse : archiveBatch)(
      access,
      String(id),
      archived === true,
    );
  } catch (error) {
    return toErrors(error);
  }
  refresh();
  return {};
}

export async function addPlacesAction(
  kind: PlaceKind,
  batchId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const access = await requireAccess();
  const values = valuesOf(form, ["startsOn", "lastDay"]);
  const personIds = form.getAll("person").map(String).filter(Boolean);
  try {
    await addPlaces(access, kindOf(kind), {
      batchId: String(batchId),
      personIds,
      startsOn: values.startsOn!,
      lastDay: values.lastDay!,
    });
  } catch (error) {
    return {
      errors: toErrors(error),
      values: { ...values, person: personIds.join(" ") },
    };
  }
  redirect(`/batches/${String(batchId)}`);
}

export async function changeDatesAction(
  kind: PlaceKind,
  id: string,
  batchId: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const access = await requireAccess();
  const values = valuesOf(form, ["startsOn", "lastDay"]);
  try {
    await changePlaceDates(access, kindOf(kind), String(id), {
      startsOn: values.startsOn!,
      lastDay: values.lastDay!,
    });
  } catch (error) {
    return { errors: toErrors(error), values };
  }
  redirect(`/batches/${String(batchId)}`);
}

export async function endPlaceAction(
  kind: PlaceKind,
  id: string,
): Promise<Errors> {
  const access = await requireAccess();
  try {
    await endPlace(access, kindOf(kind), String(id));
  } catch (error) {
    return toErrors(error);
  }
  refresh();
  return {};
}

export async function moveAction(
  id: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const access = await requireAccess();
  const values = valuesOf(form, ["batch"]);
  try {
    await moveStudent(access, String(id), values.batch!);
  } catch (error) {
    return { errors: toErrors(error), values };
  }
  redirect(`/batches/${values.batch}`);
}

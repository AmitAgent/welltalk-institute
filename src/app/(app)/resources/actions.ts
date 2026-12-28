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
  approveVersion,
  archiveResource,
  changeResource,
  createResource,
  describeLesson,
  discardDraft,
  publish,
  removeSection,
  saveSection,
  startNewVersion,
  unpublish,
  type ResourceInput,
  type SectionInput,
} from "@/modules/resources";
import {
  draftSectionWithAi,
  previewMaterialForAi,
  type AiSectionInput,
  type AskInput,
} from "@/modules/resources/ai-draft";
import type { Access } from "@/modules/access";

export async function createResourceAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const access = await requireAccess();
  const values = valuesOf(form, ["batchId", "title", "level", "description"]);
  let id: string;
  try {
    id = await createResource(
      access,
      values.batchId!,
      values as unknown as ResourceInput,
    );
  } catch (error) {
    return { errors: toErrors(error), values };
  }
  redirect(`/resources/${id}`);
}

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

export async function changeResourceAction(
  id: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const access = await requireAccess();
  const values = valuesOf(form, ["title", "level"]);
  try {
    await changeResource(
      access,
      String(id),
      values as { title: string; level: string },
    );
  } catch (error) {
    return { errors: toErrors(error), values };
  }
  redirect(`/resources/${String(id)}`);
}

export async function previewMaterialAction(
  id: string,
  input: AskInput,
): Promise<{ text?: string; errors?: Errors }> {
  const access = await requireAccess();
  try {
    return await previewMaterialForAi(access, String(id), input);
  } catch (error) {
    return { errors: toErrors(error) };
  }
}
export async function askMaterialAction(id: string, input: AiSectionInput) {
  return run((access) => draftSectionWithAi(access, String(id), input));
}
export async function describeAction(id: string, text: string) {
  return run((access) => describeLesson(access, String(id), String(text)));
}
export async function saveSectionAction(id: string, input: SectionInput) {
  return run((access) => saveSection(access, String(id), input));
}
export async function removeSectionAction(
  id: string,
  key: string,
  rev: number,
) {
  return run((access) =>
    removeSection(access, String(id), String(key), Number(rev)),
  );
}
export async function approveAction(id: string, seen: string) {
  return run((access) => approveVersion(access, String(id), String(seen)));
}
export async function newVersionAction(id: string) {
  return run((access) => startNewVersion(access, String(id)));
}
export async function discardAction(id: string) {
  return run((access) => discardDraft(access, String(id)));
}
export async function publishAction(id: string, withFile: boolean) {
  return run((access) =>
    publish(access, String(id), { withFile: withFile === true }),
  );
}
export async function unpublishAction(id: string) {
  return run((access) => unpublish(access, String(id)));
}
export async function archiveResourceAction(id: string, archived: boolean) {
  return run((access) =>
    archiveResource(access, String(id), archived === true),
  );
}

"use server";

import { requireAccess } from "@/app/access";
import { toErrors } from "@/app/form-state";
import { plainLines } from "@/lib/lines";
import {
  checkImport,
  importStudents,
  type ImportCheck,
} from "@/modules/people";

export type ImportState = {
  /** What was checked. Exactly this is saved, not what the field holds later. */
  text: string;
  error?: string;
  check?: ImportCheck;
  saved?: number;
};

export async function importAction(
  _: ImportState,
  form: FormData,
): Promise<ImportState> {
  const access = await requireAccess();
  const text = plainLines(String(form.get("text") ?? ""));
  try {
    if (form.get("step") !== "save")
      return { text, check: await checkImport(access, text) };
    const result = await importStudents(access, text);
    if ("saved" in result) return { text: "", saved: result.saved };
    return {
      text,
      check: result,
      error: "Nothing was saved. The list needs another look.",
    };
  } catch (error) {
    const errors = toErrors(error);
    return { text, error: errors.text ?? errors.form };
  }
}

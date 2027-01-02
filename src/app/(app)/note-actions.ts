"use server";

import { refresh } from "next/cache";
import { ZodError } from "zod";
import { requireAccess } from "@/app/access";
import { toErrors, type Errors } from "@/app/form-state";
import { InputError } from "@/lib/input-error";
import type { NoteAddress, NoteValue, SendResult } from "@/lib/note-outbox";
import { AccessError } from "@/modules/access";
import { getAccess } from "@/modules/access/current";
import { correctNote, saveNote } from "@/modules/evaluations/notes";

/** Answers in words instead of leaving the page, because the note must stay on the device when it cannot be saved. */
export async function sendNoteAction(
  address: NoteAddress,
  value: NoteValue,
  how: { base: number; finish: boolean; writer: string },
): Promise<SendResult> {
  const access = await getAccess();
  if (!access || access.needsTwoFactor) return { ok: false, signedOut: true };
  try {
    const result = await saveNote(access, address, value, how);
    if (how.finish && result.ok) refresh();
    return result;
  } catch (error) {
    if (error instanceof AccessError)
      return {
        ok: false,
        refused:
          "This note can no longer be saved here. The activity may be archived, the student marked absent, or the batch not yours any more.",
      };
    if (error instanceof InputError)
      return { ok: false, refused: error.message };
    if (error instanceof ZodError)
      return { ok: false, refused: error.issues[0]!.message };
    throw error;
  }
}

export async function correctNoteAction(
  address: NoteAddress,
  value: NoteValue,
  how: { base: number; reason: string },
): Promise<{ result?: SendResult; errors?: Errors }> {
  const access = await requireAccess();
  try {
    const result = await correctNote(access, address, value, how);
    if (result.ok) refresh();
    return { result };
  } catch (error) {
    return { errors: toErrors(error) };
  }
}

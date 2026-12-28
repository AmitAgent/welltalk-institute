import { ZodError } from "zod";
import { InputError } from "@/lib/input-error";
import { hideRefusal } from "./access";

/** One message for each field. "form" is for a problem with the whole form. */
export type Errors = Record<string, string | undefined>;

/** Problems the person can fix become messages. Everything else is a refusal or a fault. */
export function toErrors(error: unknown): Errors {
  if (error instanceof InputError) return { [error.field]: error.message };
  if (error instanceof ZodError) {
    const errors: Errors = {};
    for (const issue of error.issues)
      errors[String(issue.path[0] ?? "form")] ??= issue.message;
    return errors;
  }
  return hideRefusal(error);
}

/** What a form shows after an action: the problems, and what was typed, because React empties the fields. */
export type FormState = { errors: Errors; values: Record<string, string> };

export function valuesOf(form: FormData, names: readonly string[]) {
  return Object.fromEntries(
    names.map((name) => [name, String(form.get(name) ?? "").trim()]),
  );
}

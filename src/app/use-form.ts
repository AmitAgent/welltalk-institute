"use client";

import { useActionState } from "react";
import type { Errors } from "@/app/form-state";
import { NO_ANSWER, orNoAnswer } from "@/lib/no-answer";

type State = { errors: Errors; values?: object };

/** Several ticked boxes with one name become one text, as the actions return them. */
const typed = (form: FormData) =>
  Object.fromEntries(
    [...new Set(form.keys())]
      .filter((name) => !name.startsWith("$"))
      .map((name) => [name, form.getAll(name).map(String).join(" ")]),
  );

/** `useActionState` for a form that keeps what was typed when the connection fails. */
export const useForm = <S extends State>(
  action: (state: S, form: FormData) => Promise<S>,
  start: S,
) =>
  useActionState(
    (state: Awaited<S>, form: FormData): Promise<S> =>
      orNoAnswer<S>(
        () => action(state, form),
        () => ({
          ...state,
          errors: { form: NO_ANSWER },
          values: { ...state.values, ...typed(form) },
        }),
      ),
    start as Awaited<S>,
  );

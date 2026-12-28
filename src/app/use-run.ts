"use client";

import { startTransition, useState, useTransition } from "react";
import type { Errors } from "@/app/form-state";
import { NO_ANSWER, orNoAnswer } from "@/lib/no-answer";
import { useToast } from "@/components/ui/toast";

/** Runs an action, keeps what went wrong for the form, and says when it worked. */
export function useRun() {
  const [errors, setErrors] = useState<Errors>({});
  const [pending, begin] = useTransition();
  const toast = useToast();
  const run = (
    done: string,
    action: () => Promise<Errors>,
    then?: () => void,
  ) => {
    if (pending) return;
    begin(async () => {
      const result = await orNoAnswer(action, () => ({ form: NO_ANSWER }));
      setErrors(result);
      if (Object.keys(result).length > 0) return;
      if (done) toast(done);
      // Together with the new page, so a closing form never shows the old one for a moment.
      startTransition(() => then?.());
    });
  };
  return { errors, pending, run };
}

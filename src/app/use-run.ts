"use client";

import { startTransition, useState, useTransition } from "react";
import type { Errors } from "@/app/form-state";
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
      try {
        const result = await action();
        setErrors(result);
        if (Object.keys(result).length > 0) return;
        if (done) toast(done);
        // Together with the new page, so a closing form never shows the old one for a moment.
        startTransition(() => then?.());
      } catch (error) {
        // Next.js moves to another page by throwing.
        if (String((error as { digest?: string }).digest).startsWith("NEXT_"))
          throw error;
        setErrors({
          form: "It did not arrive. Your words are still here: check the connection and try again.",
        });
      }
    });
  };
  return { errors, pending, run };
}

"use client";

import { useActionState, useState, type ReactNode } from "react";
import { NO_ANSWER_EMPTY, orNoAnswer } from "@/lib/no-answer";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { FormError } from "./form-error";

type Result = { form?: string };
const safely = (action: () => Promise<Result>) =>
  orNoAnswer(action, () => ({ form: NO_ANSWER_EMPTY }));

/** An action that needs a second look. The dialog says what will happen; a refusal is shown above the button. */
export function ConfirmButton({
  text,
  busy,
  title,
  keep,
  action,
  children,
}: {
  text: string;
  /** Shown while it runs, such as "Archiving". */
  busy: string;
  title: string;
  /** The way out, such as "Keep it". */
  keep: string;
  action: () => Promise<{ form?: string }>;
  children: ReactNode;
}) {
  const [asking, setAsking] = useState(false);
  const [errors, run, pending] = useActionState(async () => {
    const result = await safely(action);
    setAsking(false);
    return result;
  }, {});
  return (
    <div className="flex w-full flex-col items-start gap-16">
      <FormError>{errors.form}</FormError>
      <Button variant="secondary" wide onClick={() => setAsking(true)}>
        {text}
      </Button>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={title}
        closeLabel={keep}
        actions={
          <form action={run}>
            <Button type="submit" pending={pending && busy}>
              {text}
            </Button>
          </form>
        }
      >
        {children}
      </Dialog>
    </div>
  );
}

/** Runs at once, for an action that loses nothing, such as "Restore". */
export function ActionButton({
  text,
  busy,
  action,
  variant = "secondary",
}: {
  text: string;
  busy: string;
  action: () => Promise<{ form?: string }>;
  variant?: "primary" | "secondary";
}) {
  const [errors, run, pending] = useActionState(() => safely(action), {});
  return (
    <form action={run} className="flex w-full flex-col items-start gap-16">
      <FormError>{errors.form}</FormError>
      <Button type="submit" variant={variant} wide pending={pending && busy}>
        {text}
      </Button>
    </form>
  );
}

"use client";

import { useActionState, useState, type ReactNode } from "react";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { FormError } from "./form-error";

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
    const result = await action();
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

/** The opposite of a confirmed action, such as "Restore": nothing is lost, so it runs at once. */
export function ActionButton({
  text,
  busy,
  action,
}: {
  text: string;
  busy: string;
  action: () => Promise<{ form?: string }>;
}) {
  const [errors, run, pending] = useActionState(action, {});
  return (
    <form action={run} className="flex w-full flex-col items-start gap-16">
      <FormError>{errors.form}</FormError>
      <Button type="submit" variant="secondary" wide pending={pending && busy}>
        {text}
      </Button>
    </form>
  );
}

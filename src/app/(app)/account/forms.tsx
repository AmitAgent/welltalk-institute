"use client";

import { useActionState } from "react";
import { renewCodesAction } from "@/app/two-factor/actions";
import { BackupCodes } from "@/app/two-factor/backup-codes";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { PasswordField } from "@/components/ui/password-field";
import { NO_ANSWER_EMPTY, orNoAnswer } from "@/lib/no-answer";
import { changePasswordAction, type PasswordState } from "./actions";

const FORM = "flex max-w-[32rem] flex-col items-start gap-16 [&>div]:w-full";

export function PasswordForm() {
  const [state, action, pending] = useActionState(
    (state: PasswordState, form: FormData) =>
      orNoAnswer<PasswordState>(
        () => changePasswordAction(state, form),
        () => ({ current: NO_ANSWER_EMPTY }),
      ),
    {},
  );
  return (
    <form action={action} className={FORM}>
      <PasswordField
        label="Current password"
        name="current"
        autoComplete="current-password"
        error={state.current}
      />
      <PasswordField
        label="New password"
        hint="At least 10 characters."
        name="new"
        autoComplete="new-password"
        error={state.next}
      />
      <p role="status" className="font-semibold empty:hidden">
        {state.done &&
          !pending &&
          "Password changed. Other devices are signed out."}
      </p>
      <Button
        type="submit"
        variant="secondary"
        wide
        pending={pending && "Saving"}
      >
        Change password
      </Button>
    </form>
  );
}

export function BackupCodesForm() {
  const [state, action, pending] = useActionState(
    (state: Awaited<ReturnType<typeof renewCodesAction>>, form: FormData) =>
      orNoAnswer(
        () => renewCodesAction(state, form),
        () => ({ error: NO_ANSWER_EMPTY }),
      ),
    {},
  );
  if (state.backupCodes)
    return (
      <div className={FORM}>
        <BackupCodes codes={state.backupCodes} />
      </div>
    );
  return (
    <form action={action} className={FORM}>
      <p>
        Two-factor is on. New codes replace all your old ones, which stop
        working at once.
      </p>
      <PasswordField
        label="Your password"
        name="password"
        autoComplete="current-password"
      />
      <TextField
        label="6-digit code"
        hint="The code your authenticator app shows now."
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
      />
      <FormError>{state.error}</FormError>
      <Button
        type="submit"
        variant="secondary"
        wide
        pending={pending && "Making codes"}
      >
        Make new backup codes
      </Button>
    </form>
  );
}

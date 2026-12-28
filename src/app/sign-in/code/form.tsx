"use client";

import { useActionState, useState } from "react";
import { Button, TextLink } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { codeAction } from "../actions";

function OneCode({ backup }: { backup: boolean }) {
  const [error, action, pending] = useActionState(
    codeAction.bind(null, backup),
    "",
  );
  return (
    <form action={action} className="flex w-full flex-col gap-16">
      {backup ? (
        <TextField
          label="Backup code"
          hint="One of the codes you saved when you set up two-factor. Each works once."
          name="code"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
        />
      ) : (
        <TextField
          label="6-digit code"
          hint="From the authenticator app on your phone."
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
        />
      )}
      <FormError>{error}</FormError>
      <Button type="submit" wide pending={pending && "Checking"}>
        Continue
      </Button>
    </form>
  );
}

export function CodeForm() {
  const [backup, setBackup] = useState(false);
  return (
    <>
      <OneCode key={String(backup)} backup={backup} />
      <Button variant="quiet" onClick={() => setBackup(!backup)}>
        {backup ? "Use the app instead" : "Use a backup code"}
      </Button>
      <TextLink href="/sign-in">Back to sign in</TextLink>
      <p className="text-ink-muted">
        No phone and no backup codes? The person who looks after the WellTalk
        server can help you back in.
      </p>
    </>
  );
}

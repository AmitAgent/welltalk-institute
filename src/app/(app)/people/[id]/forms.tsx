"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { CopyText } from "@/components/ui/copy-text";
import { Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import {
  changeAccessAction,
  invitationAction,
  resetLinkAction,
} from "../actions";

const FORM = "flex max-w-[32rem] flex-col items-start gap-16";

export function InvitationForm({
  id,
  needsEmail,
  again,
}: {
  id: string;
  needsEmail: boolean;
  /** They were invited before, so this replaces that link. */
  again: boolean;
}) {
  const [state, action, pending] = useActionState(
    invitationAction.bind(null, id),
    { errors: {} },
  );
  if (state.url)
    return (
      <div className={FORM}>
        <CopyText
          label="Invitation link. Send it to this person only. It works once, for 7 days, and is not shown again."
          text={state.url}
          button="Copy link"
        />
      </div>
    );
  return (
    <form action={action} className={`${FORM} [&>div]:w-full`}>
      {needsEmail && (
        <TextField
          label="Email"
          hint="They need one to sign in."
          name="email"
          type="email"
          autoComplete="off"
          error={state.errors.email}
        />
      )}
      {again && <p>The link is shown only once. A new one cancels the old.</p>}
      <FormError>{state.errors.form}</FormError>
      <Button type="submit" wide pending={pending && "Making the link"}>
        {again ? "Make a new invitation link" : "Make an invitation link"}
      </Button>
    </form>
  );
}

export function ResetForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(() => resetLinkAction(id), {
    errors: {},
  });
  if (state.url)
    return (
      <div className={FORM}>
        <CopyText
          label="Reset link. Send it to this person only. It works once, for 1 day, and is not shown again."
          text={state.url}
          button="Copy link"
        />
      </div>
    );
  return (
    <form action={action} className={FORM}>
      <p>
        Forgot their password? Make a link and send it to them yourself. It is
        written to the audit log.
      </p>
      <FormError>{state.errors.form}</FormError>
      <Button
        type="submit"
        variant="secondary"
        wide
        pending={pending && "Making the link"}
      >
        Make a reset link
      </Button>
    </form>
  );
}

export function AccessForm({
  id,
  name,
  removed,
}: {
  id: string;
  name: string;
  removed: boolean;
}) {
  const [asking, setAsking] = useState(false);
  const [errors, action, pending] = useActionState(async () => {
    const result = await changeAccessAction(id, removed ? "restore" : "remove");
    setAsking(false);
    return result;
  }, {});
  const submit = (text: string, busy: string) => (
    <form action={action}>
      <Button
        type="submit"
        variant={removed ? "secondary" : "primary"}
        pending={pending && busy}
      >
        {text}
      </Button>
    </form>
  );
  return (
    <div className={FORM}>
      <FormError>{errors.form}</FormError>
      {removed ? (
        <>
          <p>Their record is kept. They cannot sign in.</p>
          {submit("Give access again", "Saving")}
        </>
      ) : (
        <>
          <Button variant="secondary" wide onClick={() => setAsking(true)}>
            Remove access
          </Button>
          <Dialog
            open={asking}
            onClose={() => setAsking(false)}
            title={`Remove access for ${name}?`}
            closeLabel="Keep access"
            actions={submit("Remove access", "Removing")}
          >
            They are signed out everywhere at once, and their open links stop
            working. Their record is kept, and you can give access again later.
          </Dialog>
        </>
      )}
    </div>
  );
}

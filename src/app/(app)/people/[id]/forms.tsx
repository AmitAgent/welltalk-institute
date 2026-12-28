"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { ActionButton, ConfirmButton } from "@/components/ui/confirm-button";
import { CopyText } from "@/components/ui/copy-text";
import { FormError } from "@/components/ui/form-error";
import {
  changeAccessAction,
  invitationAction,
  resetLinkAction,
} from "../actions";

const FORM = "flex max-w-[32rem] flex-col items-start gap-16";

export function InvitationForm({
  id,
  again,
}: {
  id: string;
  /** They were invited before, so this replaces that link. */
  again: boolean;
}) {
  const [state, action, pending] = useActionState(() => invitationAction(id), {
    errors: {},
  });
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
    <form action={action} className={FORM}>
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

export const AccessForm = ({
  id,
  name,
  removed,
}: {
  id: string;
  name: string;
  removed: boolean;
}) =>
  removed ? (
    <div className={FORM}>
      <p>Their record is kept. They cannot sign in.</p>
      <ActionButton
        text="Give access again"
        busy="Saving"
        action={() => changeAccessAction(id, "restore")}
      />
    </div>
  ) : (
    <ConfirmButton
      text="Remove access"
      busy="Removing"
      title={`Remove access for ${name}?`}
      keep="Keep access"
      action={() => changeAccessAction(id, "remove")}
    >
      They are signed out everywhere at once, and their open links stop working.
      Their record is kept, and you can give access again later.
    </ConfirmButton>
  );

"use client";

import { useActionState, useEffect, useState } from "react";
import { PlainPage } from "@/components/shell/plain-page";
import { NO_ANSWER_EMPTY, orNoAnswer } from "@/lib/no-answer";
import { Button, TextLink } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/password-field";
import { ErrorState, Loading } from "@/components/ui/states";
import {
  checkLinkAction,
  setPasswordAction,
  type SetPasswordState,
} from "./link-actions";

type Check = Awaited<ReturnType<typeof checkLinkAction>>;
type Problem = Extract<Check, { ok: false }>["why"] | "offline";
type Purpose = Parameters<typeof checkLinkAction>[0];

const TITLES: Record<Problem, string> = {
  unknown: "This link does not work",
  used: "This link was already used",
  expired: "This link has expired",
  cancelled: "This link was cancelled",
  email_taken: "This email already has a login",
  limited: "Too many tries",
  not_ready: "You cannot use this link yet",
  offline: "The link could not be checked",
};
const ADVICE: Record<Problem, string> = {
  unknown: "Check that you copied all of it, or ask for a new one.",
  used: "Each link works once. If you used it, sign in with your password. If you did not, tell your institute.",
  expired: "Ask your institute for a new one.",
  cancelled: "There may be a newer link. Look for it, or ask your institute.",
  email_taken: "Ask your institute to invite you with a different email.",
  limited: "Wait 15 minutes, then open the link again.",
  not_ready:
    "Your institute must first record your date of birth or a parent's consent. Please ask them.",
  offline: "Check your connection, then open the link again.",
};

const tokenInAddress = () => window.location.hash.slice(1);

/** The token is in the part of the address that browsers never send, so this has to read it here. */
export function LinkPage({
  purpose,
  title,
}: {
  purpose: Purpose;
  title: string;
}) {
  const [check, setCheck] = useState<Check>();
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const look = () =>
      checkLinkAction(purpose, tokenInAddress()).then(setCheck, () =>
        setOffline(true),
      );
    void look();
    // Pasting a second link into the same tab changes only this part.
    window.addEventListener("hashchange", look);
    return () => window.removeEventListener("hashchange", look);
  }, [purpose]);

  const [state, action, pending] = useActionState(
    (previous: SetPasswordState, form: FormData) =>
      orNoAnswer<SetPasswordState>(
        () => setPasswordAction(purpose, tokenInAddress(), previous, form),
        () => ({ error: NO_ANSWER_EMPTY }),
      ),
    {},
  );
  const problem =
    state.why ?? (offline ? "offline" : check && !check.ok ? check.why : null);

  if (problem)
    return (
      <PlainPage title={TITLES[problem]}>
        <ErrorState title="What you can do">{ADVICE[problem]}</ErrorState>
        <TextLink href="/sign-in">Go to sign in</TextLink>
      </PlainPage>
    );
  if (!check?.ok)
    return (
      <PlainPage title={title}>
        <div className="w-full">
          <Loading label="Checking your link" />
        </div>
      </PlainPage>
    );
  return (
    <PlainPage title={title}>
      <p>
        {check.name}, you will sign in with <strong>{check.email}</strong>.
      </p>
      {purpose === "password_reset" && (
        <p>This also signs you out on every other device.</p>
      )}
      <form action={action} className="flex w-full flex-col gap-16">
        <input
          type="hidden"
          name="username"
          autoComplete="username"
          value={check.email}
          readOnly
        />
        <PasswordField
          label="New password"
          hint="At least 10 characters. A few words together are easy to remember."
          name="password"
          autoComplete="new-password"
          error={state.error}
        />
        <Button type="submit" wide pending={pending && "Saving"}>
          Save and sign in
        </Button>
      </form>
    </PlainPage>
  );
}

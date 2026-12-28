"use client";

import { useActionState } from "react";
import { encode } from "uqr";
import { NO_ANSWER_EMPTY, orNoAnswer } from "@/lib/no-answer";
import { Button, ButtonLink } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { PasswordField } from "@/components/ui/password-field";
import { confirmAction, startAction } from "./actions";
import { BackupCodes } from "./backup-codes";

/** Drawn here, so the secret is never sent to another service. */
function QrCode({ text }: { text: string }) {
  const { data, size } = encode(text, { border: 2 });
  const path = data
    .flatMap((row, y) =>
      row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")),
    )
    .join("");
  return (
    <svg
      data-secret
      role="img"
      aria-label="QR code for your authenticator app"
      viewBox={`0 0 ${size} ${size}`}
      className="w-full max-w-[15rem] rounded-panel border border-line bg-surface text-ink"
      shapeRendering="crispEdges"
    >
      <path d={path} fill="currentColor" />
    </svg>
  );
}

function Start({ action, error, pending }: StepProps) {
  return (
    <>
      <p>
        A Director can see and change everyone&apos;s access, so this account
        needs a second step: a code from an app on your phone.
      </p>
      <p>
        You need an authenticator app, such as Google Authenticator or Microsoft
        Authenticator.
      </p>
      <form action={action} className="flex w-full flex-col gap-16">
        <PasswordField
          label="Your password"
          name="password"
          autoComplete="current-password"
        />
        <FormError>{error}</FormError>
        <Button type="submit" wide pending={pending && "Starting"}>
          Start
        </Button>
      </form>
    </>
  );
}

type StepProps = {
  action: (form: FormData) => void;
  error?: string;
  pending: boolean;
};

function Confirm({ uri, action, error, pending }: StepProps & { uri: string }) {
  const secret = new URL(uri).searchParams.get("secret")!;
  return (
    <>
      <p>Scan this with your authenticator app.</p>
      <QrCode text={uri} />
      <div>
        <p>
          On this phone already?{" "}
          <a href={uri} className="link inline-flex min-h-tap items-center">
            Open it in the app
          </a>
        </p>
        <p>
          Or type this key into the app:{" "}
          <strong data-secret className="break-all">
            {secret.match(/.{1,4}/g)!.join(" ")}
          </strong>
        </p>
      </div>
      <form action={action} className="flex w-full flex-col gap-16">
        <TextField
          label="6-digit code"
          hint="The code the app shows now."
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
        />
        <FormError>{error}</FormError>
        <Button type="submit" wide pending={pending && "Checking"}>
          Turn on two-factor
        </Button>
      </form>
    </>
  );
}

export function TwoFactorSetup({ on }: { on: boolean }) {
  const [start, startStep, starting] = useActionState(
    (state: Awaited<ReturnType<typeof startAction>>, form: FormData) =>
      orNoAnswer(
        () => startAction(state, form),
        () => ({ error: NO_ANSWER_EMPTY }),
      ),
    {},
  );
  const [confirm, confirmStep, confirming] = useActionState(
    (state: Awaited<ReturnType<typeof confirmAction>>, form: FormData) =>
      orNoAnswer(
        () => confirmAction(state, form),
        () => ({ error: NO_ANSWER_EMPTY }),
      ),
    {},
  );

  if (confirm.done && start.backupCodes)
    return (
      <>
        <h2 className="text-22">Two-factor is on. Save your backup codes</h2>
        <BackupCodes codes={start.backupCodes} />
        <ButtonLink variant="secondary" href="/">
          I have saved them
        </ButtonLink>
      </>
    );
  if (on)
    return (
      <>
        <p>Two-factor is on. New backup codes are on your account page.</p>
        <ButtonLink href="/account">Go to your account</ButtonLink>
      </>
    );
  if (start.uri)
    return (
      <Confirm
        uri={start.uri}
        action={confirmStep}
        error={confirm.error}
        pending={confirming}
      />
    );
  return <Start action={startStep} error={start.error} pending={starting} />;
}

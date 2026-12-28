import type { Metadata } from "next";
import { PlainPage } from "@/components/shell/plain-page";
import { TextLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "Forgot your password?" };

export default function ForgotPasswordPage() {
  return (
    <PlainPage title="Forgot your password?">
      <p>
        WellTalk cannot send emails yet, so it cannot send you a reset link
        itself.
      </p>
      <p>
        <strong>Teachers and students:</strong> ask your Director for a reset
        link. It works once, for 1 day.
      </p>
      <p>
        <strong>Directors:</strong> ask the person who looks after the WellTalk
        server.
      </p>
      <TextLink href="/sign-in">Back to sign in</TextLink>
    </PlainPage>
  );
}

import type { Metadata, Route } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { PlainPage } from "@/components/shell/plain-page";
import { nextPage } from "@/lib/next-page";
import { getAccess } from "@/modules/access/current";
import { sentSessionCookie } from "@/modules/identity/auth";
import { SignInForm } from "./form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: PageProps<"/sign-in">) {
  const next = nextPage((await searchParams).next);
  if (await getAccess()) redirect((next ?? "/") as Route);
  return (
    <PlainPage title="Sign in">
      {next ? (
        <p>Sign in to read your feedback.</p>
      ) : (
        sentSessionCookie(await headers()) && (
          <p>You have been signed out. Sign in again to continue.</p>
        )
      )}
      <SignInForm next={next} />
      <p className="text-ink-muted">
        New here? Open the invitation link from your institute.
      </p>
    </PlainPage>
  );
}

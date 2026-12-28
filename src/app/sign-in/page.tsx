import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { PlainPage } from "@/components/shell/plain-page";
import { getAccess } from "@/modules/access/current";
import { sentSessionCookie } from "@/modules/identity/auth";
import { SignInForm } from "./form";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage() {
  if (await getAccess()) redirect("/");
  return (
    <PlainPage title="Sign in">
      {sentSessionCookie(await headers()) && (
        <p>You have been signed out. Sign in again to continue.</p>
      )}
      <SignInForm />
      <p className="text-ink-muted">
        New here? Open the invitation link from your institute.
      </p>
    </PlainPage>
  );
}

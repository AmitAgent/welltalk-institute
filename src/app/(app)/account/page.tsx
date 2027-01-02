import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { rolesText } from "@/app/(app)/people/text";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { sessionDays } from "@/modules/identity/auth";
import { SignOutButton } from "../device-notes";
import { BackupCodesForm, PasswordForm } from "./forms";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage() {
  const access = await requireAccess();
  const days = sessionDays(access.roles);
  return (
    <>
      <PageHeader title={access.name} after={access.email} />
      <PageBody>
        <Section title="This device">
          <p>
            You are signed in as {rolesText(access.roles)}. You stay signed in
            for {days === 1 ? "1 day" : `${days} days`} after signing in.
          </p>
          <SignOutButton owner={access.membershipId} />
        </Section>
        <Section title="Password">
          <PasswordForm />
        </Section>
        {access.hasTwoFactor && (
          <Section title="Backup codes">
            <BackupCodesForm />
          </Section>
        )}
      </PageBody>
    </>
  );
}

import type { ReactNode } from "react";
import { requireAccess } from "@/app/access";
import { menuFor } from "@/app/menu";
import { AppShell } from "@/components/shell/app-shell";
import { DeviceNotes } from "./device-notes";

export default async function SignedInLayout({
  children,
}: {
  children: ReactNode;
}) {
  const access = await requireAccess();
  return (
    <AppShell menu={menuFor(access)} menuNote={access.name}>
      <DeviceNotes key={access.membershipId} owner={access.membershipId} />
      {children}
    </AppShell>
  );
}

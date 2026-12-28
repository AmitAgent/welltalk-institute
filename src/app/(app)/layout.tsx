import type { ReactNode } from "react";
import { requireAccess } from "@/app/access";
import { menuFor } from "@/app/menu";
import { AppShell } from "@/components/shell/app-shell";

export default async function SignedInLayout({
  children,
}: {
  children: ReactNode;
}) {
  const access = await requireAccess();
  return (
    <AppShell menu={menuFor(access)} menuNote={access.name}>
      {children}
    </AppShell>
  );
}

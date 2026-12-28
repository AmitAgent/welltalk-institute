import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PlainPage } from "@/components/shell/plain-page";
import { Button } from "@/components/ui/button";
import { getAccess } from "@/modules/access/current";
import { signOutAction } from "../sign-in/actions";
import { TwoFactorSetup } from "./setup";

export const metadata: Metadata = { title: "Set up two-factor" };

export default async function TwoFactorPage() {
  const access = await getAccess();
  if (!access) redirect("/sign-in");
  if (!access.roles.includes("director")) redirect("/");
  return (
    <PlainPage title="Two-factor sign-in">
      {/* Stays in place when two-factor turns on, because it still has to show the backup codes. */}
      <TwoFactorSetup on={!access.needsTwoFactor} />
      <form action={signOutAction}>
        <Button type="submit" variant="quiet">
          Sign out
        </Button>
      </form>
    </PlainPage>
  );
}

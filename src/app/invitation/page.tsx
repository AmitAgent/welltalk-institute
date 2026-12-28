import type { Metadata } from "next";
import { LinkPage } from "@/app/link-form";

export const metadata: Metadata = { title: "Your invitation" };

export default function InvitationPage() {
  return <LinkPage purpose="invitation" title="Choose your password" />;
}

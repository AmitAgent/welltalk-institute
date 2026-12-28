import type { Metadata } from "next";
import { LinkPage } from "@/app/link-form";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return <LinkPage purpose="password_reset" title="Choose a new password" />;
}

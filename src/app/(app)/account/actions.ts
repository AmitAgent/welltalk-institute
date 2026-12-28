"use server";

import { headers } from "next/headers";
import { requireAccess } from "@/app/access";
import { changePassword } from "@/modules/identity/account";
import { newPasswordSchema } from "@/modules/identity/password-rules";

export type PasswordState = {
  done?: boolean;
  current?: string;
  next?: string;
};

export async function changePasswordAction(
  _: PasswordState,
  form: FormData,
): Promise<PasswordState> {
  const access = await requireAccess();
  const newPassword = newPasswordSchema.safeParse(form.get("new"));
  if (!newPassword.success)
    return { next: newPassword.error.issues[0]!.message };
  const result = await changePassword(
    access,
    {
      currentPassword: String(form.get("current") ?? ""),
      newPassword: newPassword.data,
    },
    await headers(),
  );
  if (result.ok) return { done: true };
  return {
    current:
      result.why === "wrong"
        ? "That is not your current password."
        : "Too many tries. Wait 15 minutes, then try again.",
  };
}

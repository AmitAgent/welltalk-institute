"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import {
  checkLink,
  redeemLink,
  type LinkCheck,
  type LinkProblem,
  type LinkPurpose,
} from "@/modules/identity/links";
import { newPasswordSchema } from "@/modules/identity/password-rules";
import { signIn } from "@/modules/identity/sign-in";

const purposeOf = (value: unknown): LinkPurpose =>
  value === "invitation" ? "invitation" : "password_reset";

export async function checkLinkAction(
  purpose: LinkPurpose,
  token: string,
): Promise<LinkCheck> {
  return checkLink(purposeOf(purpose), String(token), await headers());
}

export type SetPasswordState = { error?: string; why?: LinkProblem };

export async function setPasswordAction(
  purpose: LinkPurpose,
  token: string,
  _: SetPasswordState,
  form: FormData,
): Promise<SetPasswordState> {
  const password = newPasswordSchema.safeParse(form.get("password"));
  if (!password.success) return { error: password.error.issues[0]!.message };
  const request = await headers();
  const result = await redeemLink(
    purposeOf(purpose),
    String(token),
    password.data,
    request,
  );
  if (!result.ok) return { why: result.why };
  // The password is set either way. If signing in needs a code or more time, the person goes on from there.
  const next = await signIn(
    { email: result.email, password: password.data },
    request,
  );
  redirect(
    next === "signed_in"
      ? "/"
      : next === "needs_code"
        ? "/sign-in/code"
        : "/sign-in",
  );
}

"use server";

import type { Route } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { nextPage } from "@/lib/next-page";
import { signIn, signInWithCode, signOut } from "@/modules/identity/sign-in";

const TOO_MANY = "Too many tries. Wait 15 minutes, then try again.";

export type SignInState = { email: string; error: string };

export async function signInAction(
  _: SignInState,
  form: FormData,
): Promise<SignInState> {
  const email = String(form.get("email") ?? "");
  const password = String(form.get("password") ?? "");
  const result = await signIn({ email, password }, await headers());
  if (result === "signed_in")
    redirect((nextPage(form.get("next")) ?? "/") as Route);
  if (result === "needs_code") redirect("/sign-in/code");
  const error = {
    wrong: "That email and password do not match. Check both and try again.",
    limited: TOO_MANY,
    access_ended:
      "Your access to WellTalk has ended. If this is a mistake, ask your institute.",
    not_ready:
      "You cannot sign in yet. Your institute must first record your date of birth or a parent's consent. Please ask them.",
  }[result];
  return { email, error };
}

export async function codeAction(
  backup: boolean,
  _: string,
  form: FormData,
): Promise<string> {
  const code = String(form.get("code") ?? "");
  const result = await signInWithCode({ code, backup }, await headers());
  if (result === "signed_in") redirect("/");
  return {
    wrong: backup
      ? "That backup code is not right, or it was used before."
      : "That code is not right. Wait for the next one in your app and try again.",
    limited: TOO_MANY,
    start_again: "This step has expired. Go back and sign in again.",
  }[result];
}

export async function signOutAction() {
  await signOut(await headers());
  redirect("/sign-in");
}

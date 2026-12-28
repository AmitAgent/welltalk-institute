"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { hideRefusal } from "@/app/access";
import { getAccess } from "@/modules/access/current";
import {
  confirmTwoFactor,
  renewBackupCodes,
  startTwoFactor,
} from "@/modules/identity/account";

const WRONG_CODE =
  "That code is not right. Wait for the next one in your app and try again.";
const WHY = {
  wrong: "That password is not right.",
  code: WRONG_CODE,
  limited: "Too many tries. Wait 15 minutes, then try again.",
};

async function signedIn() {
  const access = await getAccess();
  if (!access) redirect("/sign-in");
  return access;
}

export type StartState = {
  error?: string;
  uri?: string;
  backupCodes?: string[];
};

export async function startAction(
  _: StartState,
  form: FormData,
): Promise<StartState> {
  const result = await startTwoFactor(
    await signedIn(),
    String(form.get("password") ?? ""),
    await headers(),
  ).catch(hideRefusal);
  return result.ok ? result : { error: WHY[result.why] };
}

export type ConfirmState = { error?: string; done?: boolean };

export async function confirmAction(
  _: ConfirmState,
  form: FormData,
): Promise<ConfirmState> {
  const result = await confirmTwoFactor(
    await signedIn(),
    String(form.get("code") ?? ""),
    await headers(),
  ).catch(hideRefusal);
  if (result.ok) return { done: true };
  return {
    error: result.why === "wrong" ? WRONG_CODE : WHY.limited,
  };
}

export async function renewCodesAction(
  _: StartState,
  form: FormData,
): Promise<StartState> {
  const result = await renewBackupCodes(
    await signedIn(),
    {
      password: String(form.get("password") ?? ""),
      code: String(form.get("code") ?? ""),
    },
    await headers(),
  ).catch(hideRefusal);
  return result.ok
    ? { backupCodes: result.backupCodes }
    : { error: WHY[result.why] };
}

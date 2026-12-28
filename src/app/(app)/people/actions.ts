"use server";

import { refresh } from "next/cache";
import { requireAccess } from "@/app/access";
import { toErrors, type Errors } from "@/app/form-state";
import {
  createInvitation,
  createPerson,
  createResetLink,
  removeAccess,
  restoreAccess,
} from "@/modules/people";

export type NewPersonState = {
  errors: Errors;
  values: { name: string; email: string; roles: string[] };
  /** `url` is empty when the person has no email, so no invitation was made. */
  created?: { id: string; name: string; url?: string };
};

export async function createPersonAction(
  _: NewPersonState,
  form: FormData,
): Promise<NewPersonState> {
  const access = await requireAccess();
  const values = {
    name: String(form.get("name") ?? ""),
    email: String(form.get("email") ?? "").trim(),
    roles: form.getAll("roles").map(String),
  };
  try {
    const { id, link } = await createPerson(access, values);
    return {
      errors: {},
      values,
      created: { id, name: values.name, url: link?.url },
    };
  } catch (error) {
    return { errors: toErrors(error), values };
  }
}

export type LinkState = { errors: Errors; url?: string };

export async function invitationAction(
  id: string,
  _: LinkState,
  form: FormData,
): Promise<LinkState> {
  const access = await requireAccess();
  try {
    const email = String(form.get("email") ?? "");
    const { url } = await createInvitation(access, String(id), email);
    refresh();
    return { errors: {}, url };
  } catch (error) {
    return { errors: toErrors(error) };
  }
}

export async function resetLinkAction(id: string): Promise<LinkState> {
  const access = await requireAccess();
  try {
    const { url } = await createResetLink(access, String(id));
    return { errors: {}, url };
  } catch (error) {
    return { errors: toErrors(error) };
  }
}

export async function changeAccessAction(
  id: string,
  change: "remove" | "restore",
): Promise<Errors> {
  const access = await requireAccess();
  try {
    await (change === "remove" ? removeAccess : restoreAccess)(
      access,
      String(id),
    );
    refresh();
    return {};
  } catch (error) {
    return toErrors(error);
  }
}

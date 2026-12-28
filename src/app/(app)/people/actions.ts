"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireAccess } from "@/app/access";
import {
  toErrors,
  valuesOf,
  type Errors,
  type FormState,
} from "@/app/form-state";
import {
  createInvitation,
  createPerson,
  createResetLink,
  editPerson,
  recordConsent,
  removeAccess,
  restoreAccess,
  withdrawConsent,
  type ConsentInput,
  type Person,
} from "@/modules/people";
import { PERSON_TEXT_FIELDS, type PersonValues } from "./person-values";

type Need = NonNullable<Person["needs"]>;

const personValues = (form: FormData): PersonValues => ({
  ...(valuesOf(form, PERSON_TEXT_FIELDS) as Omit<PersonValues, "roles">),
  roles: form.getAll("roles").map(String),
});

export type PersonState = { errors: Errors; values: PersonValues };
export type NewPersonState = PersonState & {
  /** Without `url` there is no invitation yet, and `needs` says why. */
  created?: { id: string; name: string; url?: string; needs?: Need };
};

export async function createPersonAction(
  _: NewPersonState,
  form: FormData,
): Promise<NewPersonState> {
  const access = await requireAccess();
  const values = personValues(form);
  try {
    const { id, link, needs } = await createPerson(access, values);
    return {
      errors: {},
      values,
      created: {
        id,
        name: values.name,
        url: link?.url,
        needs: needs ?? undefined,
      },
    };
  } catch (error) {
    return { errors: toErrors(error), values };
  }
}

export async function editPersonAction(
  id: string,
  _: PersonState,
  form: FormData,
): Promise<PersonState> {
  const access = await requireAccess();
  const values = personValues(form);
  try {
    await editPerson(access, String(id), values);
  } catch (error) {
    return { errors: toErrors(error), values };
  }
  redirect(`/people/${String(id)}`);
}

export async function consentAction(
  id: string,
  event: "given" | "withdrawn",
  wordingVersion: string,
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const access = await requireAccess();
  const values = valuesOf(form, [
    "guardianName",
    "relationship",
    "method",
    "happenedOn",
  ]);
  const input = values as ConsentInput;
  try {
    if (event === "withdrawn") await withdrawConsent(access, String(id), input);
    else
      await recordConsent(access, String(id), {
        ...input,
        wordingVersion: String(wordingVersion),
      });
  } catch (error) {
    return { errors: toErrors(error), values };
  }
  redirect(`/people/${String(id)}`);
}

export type LinkState = { errors: Errors; url?: string };

export async function invitationAction(id: string): Promise<LinkState> {
  const access = await requireAccess();
  try {
    const { url } = await createInvitation(access, String(id));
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

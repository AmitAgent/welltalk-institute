"use client";

import { useActionState, useId } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { CopyText } from "@/components/ui/copy-text";
import { TextField } from "@/components/ui/field";
import { createPersonAction, type NewPersonState } from "../actions";
import { ROLE_TEXT } from "../text";

const START: NewPersonState = {
  errors: {},
  values: { name: "", email: "", roles: [] },
};

export function NewPersonForm() {
  const rolesError = useId();
  const [{ errors, values, created }, action, pending] = useActionState(
    createPersonAction,
    START,
  );
  if (created)
    return (
      <div className="flex max-w-[32rem] flex-col items-start gap-24">
        <h2 className="text-22">{created.name} is added</h2>
        {created.url ? (
          <CopyText
            label="Invitation link. Send it to this person only. It works once, for 7 days, and is not shown again."
            text={created.url}
            button="Copy link"
          />
        ) : (
          <p>They have a record and no login, because there is no email.</p>
        )}
        <ButtonLink variant="secondary" href={`/people/${created.id}`}>
          See their record
        </ButtonLink>
      </div>
    );
  return (
    <form action={action} className="flex max-w-[32rem] flex-col gap-24">
      <TextField
        label="Full name"
        name="name"
        autoComplete="off"
        defaultValue={values.name}
        error={errors.name}
      />
      <TextField
        label="Email"
        optional
        hint="They sign in with it. Without one, they get a record and no login."
        name="email"
        type="email"
        autoComplete="off"
        defaultValue={values.email}
        error={errors.email}
      />
      <fieldset
        aria-describedby={errors.roles && rolesError}
        className="flex flex-col"
      >
        <legend className="font-semibold">Roles</legend>
        <p className="text-ink-muted">One person can have several.</p>
        {Object.entries(ROLE_TEXT).map(([role, label]) => (
          <label key={role} className="flex min-h-tap items-center gap-12">
            <input
              type="checkbox"
              name="roles"
              value={role}
              defaultChecked={values.roles.includes(role)}
              className="size-24 accent-brand"
            />
            {label}
          </label>
        ))}
        {errors.roles && (
          <p id={rolesError} className="text-error">
            {errors.roles}
          </p>
        )}
      </fieldset>
      <div>
        <Button type="submit" wide pending={pending && "Adding"}>
          Add person
        </Button>
      </div>
    </form>
  );
}

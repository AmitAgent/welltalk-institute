"use client";

import { useId } from "react";
import type { Errors } from "@/app/form-state";
import { TextField } from "@/components/ui/field";
import { ROLE_TEXT } from "./text";

export type PersonValues = { name: string; email: string; roles: string[] };

/** The same questions when a person is added and when they are edited. */
export function PersonFields({
  values,
  errors,
  emailHint,
}: {
  values: PersonValues;
  errors: Errors;
  emailHint: string;
}) {
  const rolesError = useId();
  return (
    <>
      <TextField
        label="Full name"
        name="name"
        autoComplete="off"
        defaultValue={values.name}
        error={errors.name}
      />
      <TextField
        label="Email"
        hint={emailHint}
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
    </>
  );
}

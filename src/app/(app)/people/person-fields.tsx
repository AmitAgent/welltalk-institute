"use client";

import { useId, useState } from "react";
import type { Errors } from "@/app/form-state";
import { TextField } from "@/components/ui/field";
import { isUnder18 } from "@/lib/dates";
import { ROLE_TEXT } from "./text";
import type { PersonValues } from "./person-values";

/** The same questions when a person is added and when they are edited. */
export function PersonFields({
  values,
  errors,
  emailHint,
  today,
}: {
  values: PersonValues;
  errors: Errors;
  emailHint: string;
  /** From the server, so a wrong clock on this device does not hide the parent's fields. */
  today: string;
}) {
  const rolesError = useId();
  const [student, setStudent] = useState(values.roles.includes("student"));
  const [birthDate, setBirthDate] = useState(values.dateOfBirth);
  const under18 = birthDate !== "" && isUnder18(birthDate, today);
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
              onChange={
                role === "student"
                  ? (event) => setStudent(event.target.checked)
                  : undefined
              }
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
      {student && (
        <>
          <TextField
            label="Phone"
            hint="For contact only. They do not sign in with it."
            name="phone"
            type="tel"
            autoComplete="off"
            defaultValue={values.phone}
            error={errors.phone}
          />
          <TextField
            label="Date of birth"
            optional
            hint="Without it they cannot be invited or sign in."
            name="dateOfBirth"
            type="date"
            autoComplete="off"
            defaultValue={values.dateOfBirth}
            onChange={(event) => setBirthDate(event.target.value)}
            error={errors.dateOfBirth}
          />
          {under18 && (
            <>
              <p>
                <strong>This student is under 18.</strong> A parent&apos;s
                details are needed. They are kept until the student is 18.
              </p>
              <TextField
                label="Parent's name"
                name="guardianName"
                autoComplete="off"
                defaultValue={values.guardianName}
                error={errors.guardianName}
              />
              <TextField
                label="Parent's phone"
                name="guardianPhone"
                type="tel"
                autoComplete="off"
                defaultValue={values.guardianPhone}
                error={errors.guardianPhone}
              />
            </>
          )}
        </>
      )}
    </>
  );
}

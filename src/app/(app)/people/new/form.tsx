"use client";

import { useActionState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { CopyText } from "@/components/ui/copy-text";
import { FormError } from "@/components/ui/form-error";
import { createPersonAction, type NewPersonState } from "../actions";
import { PersonFields } from "../person-fields";
import { NO_VALUES } from "../person-values";

const START: NewPersonState = {
  errors: {},
  values: NO_VALUES,
};

export function NewPersonForm({ today }: { today: string }) {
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
          <p>
            {created.needs === "consent"
              ? "They are under 18, so a parent's consent must be recorded before you can invite them. Open their record to do that."
              : "There is no date of birth, so they cannot be invited yet. Add it in their record."}
          </p>
        )}
        <ButtonLink variant="secondary" href={`/people/${created.id}`}>
          See their record
        </ButtonLink>
      </div>
    );
  return (
    <form action={action} className="flex max-w-[32rem] flex-col gap-24">
      <PersonFields
        values={values}
        errors={errors}
        emailHint="They sign in with it."
        today={today}
      />
      <FormError>{errors.form}</FormError>
      <div>
        <Button type="submit" wide pending={pending && "Adding"}>
          Add person
        </Button>
      </div>
    </form>
  );
}

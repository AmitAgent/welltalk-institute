"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { editPersonAction } from "../../actions";
import { PersonFields, type PersonValues } from "../../person-fields";

export function EditPersonForm({
  id,
  person,
}: {
  id: string;
  person: PersonValues;
}) {
  const [{ errors, values }, action, pending] = useActionState(
    editPersonAction.bind(null, id),
    { errors: {}, values: person },
  );
  return (
    <form action={action} className="flex max-w-[32rem] flex-col gap-24">
      <PersonFields
        values={values}
        errors={errors}
        emailHint="They sign in with it. A new email signs them out everywhere and cancels links you made for them."
      />
      <FormError>{errors.form}</FormError>
      <div>
        <Button type="submit" wide pending={pending && "Saving"}>
          Save
        </Button>
      </div>
    </form>
  );
}

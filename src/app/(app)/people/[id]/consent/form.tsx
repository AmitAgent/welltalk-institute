"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Select, TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { consentAction } from "../../actions";
import { METHOD_TEXT, RELATIONSHIP_TEXT } from "../../text";

const Options = ({ texts }: { texts: Record<string, string> }) => (
  <>
    <option value="">Choose</option>
    {Object.entries(texts).map(([value, text]) => (
      <option key={value} value={value}>
        {text}
      </option>
    ))}
  </>
);

export function ConsentForm({
  id,
  event,
  guardianName,
  today,
  wordingVersion,
}: {
  id: string;
  event: "given" | "withdrawn";
  guardianName: string;
  today: string;
  wordingVersion: string;
}) {
  const [{ errors, values }, action, pending] = useActionState(
    consentAction.bind(null, id, event, wordingVersion),
    {
      errors: {},
      values: { guardianName, happenedOn: today } as Record<string, string>,
    },
  );
  const given = event === "given";
  return (
    <form action={action} className="flex max-w-[32rem] flex-col gap-24">
      <TextField
        label={given ? "Who agreed" : "Who withdrew it"}
        name="guardianName"
        autoComplete="off"
        defaultValue={values.guardianName}
        error={errors.guardianName}
      />
      <Select
        key={`relationship ${values.relationship}`}
        label="Relationship to the student"
        name="relationship"
        defaultValue={values.relationship}
        error={errors.relationship}
      >
        <Options texts={RELATIONSHIP_TEXT} />
      </Select>
      <Select
        key={`method ${values.method}`}
        label={given ? "How they agreed" : "How they told you"}
        name="method"
        defaultValue={values.method}
        error={errors.method}
      >
        <Options texts={METHOD_TEXT} />
      </Select>
      <TextField
        label={given ? "When they agreed" : "When they withdrew it"}
        name="happenedOn"
        type="date"
        max={today}
        defaultValue={values.happenedOn}
        error={errors.happenedOn}
      />
      <FormError>{errors.form}</FormError>
      <p className="text-ink-muted">
        Your name and the time are added. A record cannot be changed later.
      </p>
      <div>
        <Button type="submit" wide pending={pending && "Saving"}>
          {given ? "Record consent" : "Withdraw consent"}
        </Button>
      </div>
    </form>
  );
}

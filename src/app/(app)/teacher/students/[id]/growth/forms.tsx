"use client";

import { useState } from "react";
import { useRun } from "@/app/use-run";
import { Button } from "@/components/ui/button";
import { ActionButton } from "@/components/ui/confirm-button";
import { TextArea } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { changeStepAction } from "./actions";

type Props = { studentId: string; stepKey: string };

export function StepControls({
  studentId,
  stepKey,
  text,
}: Props & { text: string }) {
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState(text);
  const { errors, pending, run } = useRun();
  if (!open)
    return (
      <div className="flex flex-wrap gap-12">
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Change<span className="sr-only"> {text}</span>
        </Button>
        <Button
          variant="quiet"
          pending={pending && "Removing"}
          onClick={() =>
            run("Removed", () =>
              changeStepAction(studentId, stepKey, { change: "removed" }),
            )
          }
        >
          Remove<span className="sr-only"> {text}</span>
        </Button>
        <FormError>{errors.form}</FormError>
      </div>
    );
  return (
    <form
      className="flex flex-col gap-16"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        run(
          "Changed",
          () =>
            changeStepAction(studentId, stepKey, {
              change: "changed",
              text: words,
            }),
          () => setOpen(false),
        );
      }}
    >
      <TextArea
        label="Next step in your words"
        rows={2}
        value={words}
        onChange={(event) => setWords(event.target.value)}
        error={errors.text}
      />
      <FormError>{errors.form}</FormError>
      <div className="flex flex-col gap-12 tablet:flex-row">
        <Button type="submit" wide pending={pending && "Saving"}>
          Save
        </Button>
        <Button variant="quiet" wide onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export const PutBack = ({ studentId, stepKey }: Props) => (
  <ActionButton
    text="Put back"
    busy="Saving"
    action={() => changeStepAction(studentId, stepKey, { change: "restored" })}
  />
);

"use client";

import { useState, useTransition } from "react";
import type { Errors } from "@/app/form-state";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { useToast } from "@/components/ui/toast";
import type { FeedbackWords } from "@/modules/evaluations/feedback";
import { rejectAction, saveDraftAction, shareAction } from "./actions";

const PARTS = [
  ["didWell", "Did well"],
  ["workOn", "Work on"],
  ["nextStep", "Next step"],
] as const;

/** The page gives this a new key after every change, so it always starts from the newest version. */
export function FeedbackForm({
  id,
  readers,
  first,
  reason: firstReason,
  basedOn,
  seen,
  draftId,
  shared,
}: {
  id: string;
  /** Who will see it, such as "Asha Sample" or "everyone in Group A". */
  readers: string;
  first: FeedbackWords;
  reason: string;
  basedOn: string | null;
  seen: number;
  draftId: string | null;
  /** Students see an earlier version already, so a change needs a reason. */
  shared: boolean;
}) {
  const [words, setWords] = useState(first);
  const [reason, setReason] = useState(firstReason);
  const [open, setOpen] = useState(!shared || !!draftId);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState("");
  const [pending, begin] = useTransition();
  const toast = useToast();
  const run = (name: string, done: string, action: () => Promise<Errors>) => {
    if (pending) return;
    setBusy(name);
    begin(async () => {
      try {
        const result = await action();
        setErrors(result);
        if (Object.keys(result).length === 0) toast(done);
      } catch {
        setErrors({
          form: "It did not arrive. Your words are still here: check the connection and try again.",
        });
      }
    });
  };
  const input = { ...words, reason, basedOn, seen };

  if (!open)
    return (
      <div>
        <Button variant="secondary" wide onClick={() => setOpen(true)}>
          Change the shared feedback
        </Button>
      </div>
    );
  return (
    <form
      className="flex flex-col gap-24"
      onSubmit={(event) => {
        event.preventDefault();
        run("share", "Approved and shared", () => shareAction(id, input));
      }}
    >
      {PARTS.map(([name, label]) => (
        <TextArea
          key={name}
          label={label}
          optional
          rows={3}
          maxLength={1500}
          value={words[name]}
          onChange={(event) =>
            setWords({ ...words, [name]: event.target.value })
          }
          error={errors[name]}
        />
      ))}
      {shared && (
        <TextField
          label="Why are you changing it?"
          hint="For the teachers of this batch. The student sees only that it was corrected."
          maxLength={300}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          error={errors.reason}
        />
      )}
      <FormError>{errors.form}</FormError>
      <div className="flex flex-col gap-12">
        <p className="text-ink-muted">
          Sharing shows it to {readers}. Your note stays with the teachers.
        </p>
        <div className="flex flex-col gap-12 tablet:flex-row tablet:flex-wrap">
          <Button
            type="submit"
            size="large"
            wide
            pending={pending && busy === "share" && "Sharing"}
          >
            Approve and share
          </Button>
          <Button
            size="large"
            wide
            variant="secondary"
            pending={pending && busy === "draft" && "Saving"}
            onClick={() =>
              run("draft", "Draft saved", () => saveDraftAction(id, input))
            }
          >
            Save as a draft
          </Button>
          {draftId && (
            <Button
              size="large"
              wide
              variant="quiet"
              pending={pending && busy === "reject" && "Rejecting"}
              onClick={() =>
                run("reject", "Draft rejected", () => rejectAction(id, draftId))
              }
            >
              Reject draft
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}

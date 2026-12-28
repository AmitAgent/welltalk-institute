"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { Errors } from "@/app/form-state";
import { Button } from "@/components/ui/button";
import { FeedbackPanel } from "@/components/ui/feedback-panel";
import { TextArea, TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { useToast } from "@/components/ui/toast";
import type { AiDetails, FeedbackWords } from "@/modules/evaluations/feedback";
import {
  askAiAction,
  rejectAction,
  saveDraftAction,
  shareAction,
} from "./actions";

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
  aiState,
  aiDraft,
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
  /** "no_words" when the note is only a mark or tags, so there is nothing to reword. */
  aiState: "off" | "ready" | "over_budget" | "no_words";
  /** Set when the open draft was written by AI and nobody has changed it. */
  aiDraft: AiDetails | null;
}) {
  const [words, setWords] = useState(first);
  const [reason, setReason] = useState(firstReason);
  const [open, setOpen] = useState(!shared || !!draftId);
  /** The AI's draft is shown as it is until the teacher chooses to edit it or to write their own. */
  const [asIs, setAsIs] = useState(!!aiDraft);
  const [own, setOwn] = useState(false);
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
  const input = { ...words, reason, basedOn: own ? null : basedOn, seen };

  const ask = (
    <AskAi
      id={id}
      state={aiState}
      again={!!aiDraft}
      untouched={asIs || PARTS.every(([name]) => words[name] === first[name])}
    />
  );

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
      {!aiDraft && ask}
      {asIs && aiDraft ? (
        <AiDraft
          words={first}
          details={aiDraft}
          onEdit={() => setAsIs(false)}
          onOwn={() => {
            setAsIs(false);
            setOwn(true);
            setWords({ didWell: "", workOn: "", nextStep: "" });
          }}
        />
      ) : (
        PARTS.map(([name, label]) => (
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
        ))
      )}
      {aiDraft && ask}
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
          {!asIs && (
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
          )}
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

/** Asking never blocks the form. A draft that arrives after the teacher began to write waits until it is wanted. */
function AskAi({
  id,
  state,
  again,
  untouched,
}: {
  id: string;
  state: "off" | "ready" | "over_budget" | "no_words";
  again: boolean;
  untouched: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [waiting, setWaiting] = useState(false);
  const [arrived, setArrived] = useState(false);
  const isUntouched = useRef(untouched);
  useEffect(() => {
    isUntouched.current = untouched;
  }, [untouched]);
  if (state === "off") return null;
  if (state === "over_budget" || state === "no_words")
    return (
      <p className="text-ink-muted">
        {state === "over_budget"
          ? "This month's AI budget is used up. Write the feedback by hand."
          : "AI can only reword a note with words in it. Write the feedback by hand."}
      </p>
    );
  async function ask() {
    setWaiting(true);
    setError(undefined);
    try {
      const errors = await askAiAction(id);
      const problem = errors.ai ?? errors.form;
      if (problem) setError(problem);
      else if (isUntouched.current) router.refresh();
      else setArrived(true);
    } catch {
      setError(
        "The AI cannot be reached right now. Your note is safe. Write the feedback by hand, or try again.",
      );
    }
    setWaiting(false);
  }
  return (
    <div className="flex flex-col items-start gap-12">
      <FormError>{error}</FormError>
      {arrived ? (
        <div role="status" className="flex flex-col items-start gap-12">
          <p>
            An AI draft is ready. Opening it removes what you have typed since.
            You can also go on by hand.
          </p>
          <Button variant="ai" wide onClick={() => router.refresh()}>
            Open the AI draft
          </Button>
        </div>
      ) : (
        <>
          <Button
            variant="ai"
            wide
            unavailable={!untouched}
            pending={waiting && "AI is writing. You can go on by hand"}
            onClick={() => void ask()}
          >
            {again ? "Ask AI for another draft" : "Draft from the note with AI"}
          </Button>
          <p className="text-ink-muted">
            AI only rewords the note. The names of this batch, contacts and ages
            are taken out before it is sent.
          </p>
        </>
      )}
    </div>
  );
}

function AiDraft({
  words,
  details,
  onEdit,
  onOwn,
}: {
  words: FeedbackWords;
  details: AiDetails;
  onEdit: () => void;
  onOwn: () => void;
}) {
  return (
    <div className="flex flex-col gap-16">
      <FeedbackPanel
        source={{ kind: "ai-draft" }}
        title="From your note"
        {...words}
        actions={
          <>
            <Button variant="secondary" onClick={onEdit}>
              Edit
            </Button>
            <Button variant="quiet" onClick={onOwn}>
              Write my own
            </Button>
          </>
        }
      />
      <section className="flex flex-col gap-8">
        <h3 className="font-text text-16">Where each point comes from</h3>
        <ul className="flex flex-col gap-12">
          {details.points.map((point, index) => (
            <li key={index} className="[overflow-wrap:anywhere]">
              {point.text}{" "}
              <q className="bg-brand-soft box-decoration-clone px-4 py-4 [quotes:none]">
                {point.quote}
              </q>
            </li>
          ))}
        </ul>
        {words.nextStep && (
          <p className="text-ink-muted">
            The next step is the AI&apos;s suggestion. It is not from your note.
          </p>
        )}
      </section>
      {details.removed.length > 0 && (
        <section className="flex flex-col gap-8">
          <h3 className="font-text text-16">
            Removed. Students will not see this
          </h3>
          <ul className="flex flex-col gap-12">
            {details.removed.map((point, index) => (
              <li key={index} className="[overflow-wrap:anywhere]">
                <s>{point.text}</s>{" "}
                <span className="text-ink-muted">{point.why}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import type { Errors } from "@/app/form-state";
import { Button } from "@/components/ui/button";
import { FeedbackPanel } from "@/components/ui/feedback-panel";
import { TextArea, TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { useToast } from "@/components/ui/toast";
import { hideWords, piecesOf, wordsIn } from "@/lib/hidden-words";
import type { Confirmed } from "@/modules/evaluations/ai-draft";
import type { AiDetails, FeedbackWords } from "@/modules/evaluations/feedback";
import {
  askAiAction,
  previewAiAction,
  rejectAction,
  saveDraftAction,
  shareAction,
} from "./actions";

type AskState = "off" | "ready" | "over_budget" | "not_available" | "no_words";
const CANNOT_ASK = {
  over_budget: "This month's AI budget is used up. Write the feedback by hand.",
  not_available:
    "AI drafts are not available for this feedback. Write it by hand.",
  no_words:
    "AI can only reword a note with words in it. Write the feedback by hand.",
};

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
  aiState: AskState;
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
  state: AskState;
  again: boolean;
  untouched: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [waiting, setWaiting] = useState(false);
  const [arrived, setArrived] = useState(false);
  /** The text to be sent, while the teacher checks it. */
  const [checking, setChecking] = useState<string | null>(null);
  const isUntouched = useRef(untouched);
  useEffect(() => {
    isUntouched.current = untouched;
  }, [untouched]);
  if (state === "off") return null;
  if (state !== "ready")
    return <p className="text-ink-muted">{CANNOT_ASK[state]}</p>;
  /** Neither step touches what the teacher has typed. */
  async function step(work: () => Promise<Errors>) {
    setWaiting(true);
    setError(undefined);
    try {
      const errors = await work();
      setError(errors.ai ?? errors.form);
    } catch {
      setError(
        "The AI cannot be reached right now. Your note is safe. Write the feedback by hand, or try again.",
      );
    }
    setWaiting(false);
  }
  const look = () =>
    step(async () => {
      const { text, errors } = await previewAiAction(id);
      if (text !== undefined) setChecking(text);
      return errors ?? {};
    });
  const send = (confirmed: Confirmed) =>
    step(async () => {
      setChecking(null);
      const errors = await askAiAction(id, confirmed);
      if (Object.keys(errors).length === 0) {
        if (isUntouched.current) router.refresh();
        else setArrived(true);
      }
      return errors;
    });
  if (checking !== null)
    return (
      <CheckText
        text={checking}
        onSend={send}
        onCancel={() => setChecking(null)}
      />
    );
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
            onClick={() => void look()}
          >
            {again ? "Ask AI for another draft" : "Draft from the note with AI"}
          </Button>
          <p className="text-ink-muted">
            You see the exact text first. Nothing is sent until you agree.
          </p>
        </>
      )}
    </div>
  );
}

/** The exact text that will leave WellTalk. Tapping a word hides it everywhere in the text. */
function CheckText({
  text,
  onSend,
  onCancel,
}: {
  text: string;
  onSend: (confirmed: Confirmed) => void;
  onCancel: () => void;
}) {
  const [hidden, setHidden] = useState<string[]>([]);
  const final = hideWords(text, hidden).text;
  const lines = piecesOf(text);
  const shown = piecesOf(final);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  function tap(words: string[], on: boolean) {
    const these = words.map((word) => word.toLowerCase());
    setHidden(
      on
        ? hidden.filter((word) => !these.includes(word))
        : [...new Set([...hidden, ...these])],
    );
  }
  return (
    <section
      aria-labelledby="ai-text"
      className="flex flex-col gap-16 rounded-panel border border-dashed border-ink-muted bg-surface p-16"
    >
      <h3
        id="ai-text"
        ref={heading}
        tabIndex={-1}
        className="font-text text-18 outline-none"
      >
        This text goes to the AI
      </h3>
      <p id="ai-text-help">
        Tap a word to hide it. WellTalk looks for names of this batch, contacts
        and ages, but the check is not perfect. Read it before you send it.
      </p>
      <div
        role="group"
        aria-label="Words to send"
        aria-describedby="ai-text-help"
        className="flex flex-col gap-4"
      >
        {lines.map((line, i) => (
          <div key={i} className="flex flex-wrap gap-x-4">
            {line.map((piece, j) => {
              const words = wordsIn(piece);
              if (words.length === 0)
                return (
                  <span key={j} className="flex min-h-tap items-center px-4">
                    {piece}
                  </span>
                );
              const on = words.every((word) =>
                hidden.includes(word.toLowerCase()),
              );
              return (
                <button
                  key={j}
                  type="button"
                  aria-pressed={on}
                  onClick={() => tap(words, on)}
                  className="min-h-tap min-w-tap rounded-control px-4 underline decoration-control-line decoration-dotted underline-offset-4 transition-colors [overflow-wrap:anywhere] hover:bg-brand-soft aria-pressed:bg-brand-soft aria-pressed:no-underline"
                >
                  {shown[i]?.[j] ?? piece}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-12 tablet:flex-row">
        <Button
          variant="ai"
          wide
          unavailable={wordsIn(final).length === 0}
          onClick={() => onSend({ text: final, hidden })}
        >
          Send this text to the AI
        </Button>
        <Button variant="quiet" wide onClick={onCancel}>
          Do not send
        </Button>
      </div>
    </section>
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

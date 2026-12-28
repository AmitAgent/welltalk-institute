"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import type { Errors } from "@/app/form-state";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { Button, ButtonLink, TextLink } from "@/components/ui/button";
import { OriginalNote } from "@/components/ui/feedback-panel";
import { Select, TextArea, TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { Ticks } from "@/components/ui/progress";
import {
  keyOf,
  type NoteValue,
  type OutNote,
  type ServerNote,
} from "@/lib/note-outbox";
import type { NoteTarget } from "@/modules/evaluations/notes";
import { outboxOf, useOutbox } from "../../../device-notes";
import { correctNoteAction } from "../../../note-actions";

type Activity = {
  id: string;
  title: string;
  batchName: string;
  maxMark: number | null;
};
const nameOf = (target: NoteTarget) => `${target.kind}:${target.id}`;
const valueOf = ({ note, tags, mark }: NoteValue): NoteValue => ({
  note,
  tags,
  mark,
});
const isEmpty = ({ note, tags, mark }: NoteValue) =>
  !note.trim() && tags.length === 0 && mark === null;

/**
 * All students are here at once, so going to the next one is instant and needs no connection. What is typed lives in
 * the outbox; what the server has lives in `saved`. This screen only shows the two.
 */
export function NotePad({
  owner,
  activity,
  tags,
  targets,
  start,
}: {
  owner: string;
  activity: Activity;
  tags: string[];
  targets: NoteTarget[];
  start: string;
}) {
  const router = useRouter();
  const box = useOutbox(owner);
  const [chosen, setChosen] = useState(start);
  const [toFeedback, setToFeedback] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const index = Math.max(
    0,
    targets.findIndex((t) => nameOf(t) === chosen),
  );
  const target = targets[index]!;
  const next = targets[index + 1];

  const at = (t: NoteTarget) => {
    const address = { activityId: activity.id, kind: t.kind, targetId: t.id };
    const key = keyOf(address);
    const newer = box.saved.get(key);
    return {
      address,
      key,
      out: box.notes.get(key),
      saved: newer && newer.revision >= t.saved.revision ? newer : t.saved,
    };
  };
  const done = (t: NoteTarget) => {
    const { out, saved } = at(t);
    return saved.version > 0 || !!out?.finish;
  };
  const here = at(target);
  const feedbackId =
    toFeedback === here.key && here.saved.version > 0
      ? here.saved.evaluationId
      : null;
  useEffect(() => {
    if (feedbackId)
      router.push(`/activities/${activity.id}/feedback/${feedbackId}`);
  }, [feedbackId, activity.id, router]);

  function go(name: string) {
    setChosen(name);
    window.history.replaceState(null, "", `?for=${name}`);
    window.scrollTo({ top: 0 });
    // Screen readers hear who is next; the keyboard starts at the top of the note.
    top.current?.focus();
  }
  const expected = targets.filter((t) => t.expected);
  const progress = `${expected.filter(done).length} of ${expected.length} notes written`;
  const stateText = (t: NoteTarget) => {
    const { out, saved } = at(t);
    if (out?.state === "conflict") return "Two notes: choose one";
    if (out?.state === "refused" || out?.failed) return "Only on this device";
    if (done(t)) return "Note saved";
    if (out || !isEmpty(saved)) return "Being written";
    return t.expected ? "No note yet" : "Optional";
  };

  return (
    <>
      <PageHeader
        title={target.name}
        before={`${activity.title}, ${activity.batchName}`}
        after={target.detail}
        context={`${index + 1} of ${targets.length}`}
      />
      <PageBody>
        <div className="flex flex-col gap-40 tablet:grid tablet:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] tablet:items-start">
          <nav
            aria-label="Students and groups"
            className="hidden flex-col gap-16 tablet:flex"
          >
            <Ticks
              done={expected.filter(done).length}
              total={expected.length}
              text={progress}
            />
            <ul className="flex flex-col gap-4">
              {targets.map((t) => (
                <li key={nameOf(t)}>
                  <button
                    type="button"
                    aria-current={t === target ? "true" : undefined}
                    onClick={() => go(nameOf(t))}
                    className="flex min-h-tap w-full flex-col rounded-control px-12 py-8 text-left transition-colors hover:bg-brand-soft aria-[current=true]:bg-brand-soft"
                  >
                    <strong className="[overflow-wrap:anywhere]">
                      {t.name}
                    </strong>
                    <span className="text-14">{stateText(t)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          <div
            ref={top}
            tabIndex={-1}
            role="group"
            aria-label={`${target.name}, ${index + 1} of ${targets.length}`}
            className="flex min-w-0 flex-col gap-24 outline-none"
          >
            <One
              key={`${here.key}:${here.saved.version}`}
              owner={owner}
              activityId={activity.id}
              maxMark={activity.maxMark}
              tags={tags}
              keeps={box.keeps}
              address={here.address}
              out={here.out}
              saved={here.saved}
              next={next && { name: next.name, go: () => go(nameOf(next)) }}
              onFeedback={() => setToFeedback(here.key)}
            />
            <div className="tablet:hidden">
              <Select
                label="Go to"
                hint={`${progress}.`}
                value={nameOf(target)}
                onChange={(event) => go(event.target.value)}
              >
                {targets.map((t) => (
                  <option key={nameOf(t)} value={nameOf(t)}>
                    {t.name}, {stateText(t).toLowerCase()}
                  </option>
                ))}
              </Select>
            </div>
            <p>
              <TextLink href={`/activities/${activity.id}`}>
                Back to the activity
              </TextLink>
            </p>
          </div>
        </div>
      </PageBody>
    </>
  );
}

type OneProps = {
  owner: string;
  activityId: string;
  address: Parameters<typeof keyOf>[0];
  maxMark: number | null;
  tags: string[];
  keeps: boolean;
  out: OutNote | undefined;
  saved: ServerNote;
  next?: { name: string; go: () => void };
  onFeedback: () => void;
};

function One(props: OneProps) {
  const { owner, address, out, saved, maxMark, next } = props;
  const [correction, setCorrection] = useState<NoteValue | null>(null);
  const key = keyOf(address);
  const forget = () => outboxOf(owner).drop(key);

  if (correction)
    return (
      <Correction
        {...props}
        first={correction}
        base={(out?.theirs ?? saved).revision}
        onClose={() => setCorrection(null)}
        onSaved={forget}
      />
    );
  if (out?.state === "conflict" && out.theirs) {
    const original = out.theirs.version > 0;
    return (
      <div className="flex flex-col gap-24">
        <div role="alert">
          <h2 className="text-22">This note was changed on another device</h2>
          <p>Nothing was overwritten. Choose which one to go on with.</p>
        </div>
        <Shown title="On this device" value={out.value} maxMark={maxMark} />
        <Shown
          title={
            original
              ? "Already saved from the other device"
              : "From the other device"
          }
          value={out.theirs}
          maxMark={maxMark}
        />
        <div className="flex flex-col gap-12 tablet:flex-row tablet:flex-wrap">
          {original ? (
            <Button wide onClick={() => setCorrection(out.value)}>
              Correct it with this device&apos;s note
            </Button>
          ) : (
            <Button wide onClick={() => outboxOf(owner).keepMine(key)}>
              Use this device&apos;s note
            </Button>
          )}
          <Button wide variant="secondary" onClick={forget}>
            {original ? "Keep the saved note" : "Use the other note"}
          </Button>
        </div>
      </div>
    );
  }
  if (out?.state === "refused")
    return (
      <div className="flex flex-col gap-24">
        <div role="alert">
          <h2 className="text-22">This note could not be saved</h2>
          <p>{out.message}</p>
        </div>
        <Shown
          title="Only on this device"
          value={out.value}
          maxMark={maxMark}
        />
        <div className="flex flex-col gap-12 tablet:flex-row">
          <Button
            wide
            onClick={() => outboxOf(owner).write(address, out.value, out.base)}
          >
            Try again
          </Button>
          <Button wide variant="secondary" onClick={forget}>
            Delete it from this device
          </Button>
        </div>
      </div>
    );
  if (saved.version > 0)
    return (
      <div className="flex flex-col gap-24">
        <Shown
          title={
            saved.version > 1
              ? "Your note, corrected. The original is kept too"
              : "The note, kept as written"
          }
          value={saved}
          maxMark={maxMark}
        />
        <div className="flex flex-col gap-12 tablet:flex-row tablet:flex-wrap">
          {next && (
            <Button wide onClick={next.go}>
              Go to {next.name}
            </Button>
          )}
          <ButtonLink
            wide
            variant={next ? "secondary" : "primary"}
            href={`/activities/${props.activityId}/feedback/${saved.evaluationId!}`}
          >
            Feedback
          </ButtonLink>
          <Button
            wide
            variant="quiet"
            onClick={() => setCorrection(valueOf(saved))}
          >
            Correct this note
          </Button>
        </div>
      </div>
    );
  return <Writing {...props} />;
}

function Writing({
  owner,
  address,
  out,
  saved,
  maxMark,
  tags,
  keeps,
  next,
  onFeedback,
}: OneProps) {
  const value = valueOf(out?.value ?? saved);
  const [error, setError] = useState<string>();
  const [badMark, setBadMark] = useState(false);
  const write = (change: Partial<NoteValue>, finish = false) =>
    outboxOf(owner).write(
      address,
      { ...value, ...change },
      saved.revision,
      finish,
    );
  function save(then?: () => void) {
    if (badMark) return;
    if (isEmpty(value))
      return setError("Write a note, tap a word or give a mark.");
    setError(undefined);
    write({}, true);
    then?.();
  }
  return (
    <form
      className="flex flex-col gap-24"
      onSubmit={(event) => {
        event.preventDefault();
        save(next?.go);
      }}
    >
      <NoteFields
        value={value}
        onChange={(change) => {
          setError(undefined);
          write(change);
        }}
        onBadMark={setBadMark}
        tags={tags}
        maxMark={maxMark}
      />
      <FormError>{error}</FormError>
      <div className="flex flex-col gap-12 tablet:flex-row tablet:flex-wrap">
        <Button type="submit" wide size="large">
          {next ? `Save and go to ${next.name}` : "Save"}
        </Button>
        <Button
          wide
          size="large"
          variant="secondary"
          pending={out?.finish && !out.failed && "Saving"}
          onClick={() => save(onFeedback)}
        >
          Save and write feedback
        </Button>
        {next && isEmpty(value) && (
          <Button wide variant="quiet" onClick={next.go}>
            Skip for now
          </Button>
        )}
      </div>
      <Sending out={out} saved={saved} keeps={keeps} />
    </form>
  );
}

function Sending({
  out,
  saved,
  keeps,
}: Pick<OneProps, "out" | "saved" | "keeps">) {
  const trouble = out?.failed
    ? {
        connection:
          "No connection. The note is safe on this device and goes out by itself later.",
        signed_out:
          "You are signed out. The note is safe on this device: sign in again to send it.",
      }[out.failed]
    : !keeps && out
      ? "This browser cannot keep notes. Stay on this page until the note is saved."
      : "";
  return (
    <>
      <p role="status" className="font-semibold empty:hidden">
        {trouble}
      </p>
      {!trouble && (
        <p className="text-ink-muted">
          {out
            ? "Saving"
            : saved.revision > 0
              ? "Saved. Students cannot see your notes."
              : "It saves by itself. Students cannot see your notes."}
        </p>
      )}
    </>
  );
}

function NoteFields({
  value,
  onChange,
  onBadMark,
  tags,
  maxMark,
}: {
  value: NoteValue;
  onChange: (change: Partial<NoteValue>) => void;
  onBadMark: (bad: boolean) => void;
  tags: string[];
  maxMark: number | null;
}) {
  const choices = [...new Set([...tags, ...value.tags])];
  return (
    <>
      <TextArea
        label="What did you notice?"
        optional
        rows={4}
        maxLength={4000}
        value={value.note}
        onChange={(event) => onChange({ note: event.target.value })}
      />
      <fieldset className="flex flex-col gap-12">
        <legend className="mb-12 font-semibold">
          Tap to add{" "}
          <span className="font-normal text-ink-muted">(optional)</span>
        </legend>
        <div className="flex flex-wrap gap-8">
          {choices.map((tag) => {
            const on = value.tags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                aria-pressed={on}
                onClick={() =>
                  onChange({
                    tags: on
                      ? value.tags.filter((t) => t !== tag)
                      : [...value.tags, tag],
                  })
                }
                className="min-h-tap rounded-control drawn-line border-control-line bg-surface px-12 py-8 transition-colors hover:bg-brand-soft aria-pressed:border-brand aria-pressed:bg-brand-soft"
              >
                {tag}
              </button>
            );
          })}
        </div>
      </fieldset>
      {maxMark !== null && (
        <Mark
          max={maxMark}
          mark={value.mark}
          onChange={(mark) => onChange({ mark })}
          onBad={onBadMark}
        />
      )}
    </>
  );
}

function Mark({
  max,
  mark,
  onChange,
  onBad,
}: {
  max: number;
  mark: number | null;
  onChange: (mark: number | null) => void;
  onBad: (bad: boolean) => void;
}) {
  /** Only while it is not a mark. A wrong number must be seen, never changed quietly into another one. */
  const [wrong, setWrong] = useState<string | null>(null);
  function set(text: string) {
    const good = text === "" || (/^\d{1,3}$/.test(text) && Number(text) <= max);
    setWrong(good ? null : text);
    onBad(!good);
    onChange(good && text !== "" ? Number(text) : null);
  }
  const step = (label: string, sign: string, to: number, stop: boolean) => (
    <Button
      variant="quiet"
      aria-label={label}
      unavailable={stop}
      onClick={() => set(String(to))}
    >
      <span aria-hidden="true" className="text-22">
        {sign}
      </span>
    </Button>
  );
  return (
    <div className="flex items-end gap-8">
      {step("One less", "−", (mark ?? max + 1) - 1, mark === 0)}
      <div className="w-full min-w-0 tablet:max-w-[14rem]">
        <TextField
          label={`Mark out of ${max}`}
          optional
          inputMode="numeric"
          autoComplete="off"
          placeholder="No mark"
          value={wrong ?? (mark === null ? "" : String(mark))}
          onChange={(event) => set(event.target.value.trim())}
          error={
            wrong === null ? undefined : `A whole number from 0 to ${max}.`
          }
        />
      </div>
      {step("One more", "+", (mark ?? 0) + 1, mark === max)}
    </div>
  );
}

/** Kept only on this page until it is saved, because it needs a reason and must be meant. */
function Correction({
  address,
  first,
  base,
  tags,
  maxMark,
  onClose,
  onSaved,
}: Pick<OneProps, "address" | "tags" | "maxMark"> & {
  first: NoteValue;
  base: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [value, setValue] = useState(first);
  const [reason, setReason] = useState("");
  const [badMark, setBadMark] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, begin] = useTransition();
  const send = () =>
    begin(async () => {
      try {
        const { result, errors } = await correctNoteAction(address, value, {
          base,
          reason,
        });
        if (result?.ok) {
          onSaved();
          onClose();
        } else
          setErrors(
            errors ?? {
              form: "Someone corrected this note meanwhile. Copy your words, then open the page again.",
            },
          );
      } catch {
        setErrors({
          form: "It could not be saved. Check the connection and try again.",
        });
      }
    });
  return (
    <form
      className="flex flex-col gap-24"
      onSubmit={(event) => {
        event.preventDefault();
        if (!badMark && !pending) send();
      }}
    >
      <div>
        <h2 className="text-22">Correct this note</h2>
        <p>The original stays. Your correction is kept beside it.</p>
      </div>
      <NoteFields
        value={value}
        onChange={(change) => setValue({ ...value, ...change })}
        onBadMark={setBadMark}
        tags={tags}
        maxMark={maxMark}
      />
      <TextField
        label="Why are you correcting it?"
        hint="For the teachers of this batch. Students do not see it."
        maxLength={300}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        error={errors.reason}
      />
      <FormError>{errors.form ?? errors.note ?? errors.mark}</FormError>
      <div className="flex flex-col gap-12 tablet:flex-row">
        <Button type="submit" wide pending={pending && "Saving"}>
          Save the correction
        </Button>
        <Button wide variant="quiet" onClick={onClose}>
          Leave it as it is
        </Button>
      </div>
    </form>
  );
}

function Shown({
  title,
  value,
  maxMark,
}: {
  title: string;
  value: NoteValue;
  maxMark: number | null;
}) {
  const parts: ReactNode[] = [];
  if (value.tags.length > 0) parts.push(value.tags.join(", "));
  if (value.mark !== null)
    parts.push(`Mark ${value.mark}${maxMark ? ` out of ${maxMark}` : ""}`);
  return (
    <section className="flex flex-col gap-8 [overflow-wrap:anywhere]">
      <h2 className="font-text text-16">{title}</h2>
      {value.note.trim() ? (
        <p className="whitespace-pre-wrap">
          <OriginalNote>{value.note}</OriginalNote>
        </p>
      ) : (
        <p className="text-ink-muted">No words</p>
      )}
      {parts.length > 0 && <p>{parts.join(". ")}</p>}
    </section>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useRun } from "@/app/use-run";
import { Button } from "@/components/ui/button";
import { TextArea, TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { draftKey } from "@/lib/tab-drafts";
import type { OpenItem, PracticeKind } from "@/modules/practice/rules";
import { handInAction } from "../actions";

type Draft = { attemptId: string; answers: Record<string, string> };

/** crypto.randomUUID is missing on a page without https, such as a phone in the local network. */
function newId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  return [...bytes]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .replace(/^(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
}

/** The words of a sentence as buttons. Tapped words go to the end; tapped again they come back. */
function BuildSentence({
  number,
  words,
  value,
  onChange,
}: {
  number: number;
  words: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  const used = value ? value.split(" ") : [];
  const left = [...words];
  for (const word of used) {
    const at = left.indexOf(word);
    if (at >= 0) left.splice(at, 1);
  }
  const chip =
    "min-h-tap min-w-tap rounded-control drawn-line border-control-line bg-surface px-12";
  return (
    <div className="flex flex-col gap-12">
      <div
        role="group"
        aria-label={`Your sentence ${number}`}
        className="flex min-h-[3.75rem] flex-wrap items-center gap-8 rounded-control border border-line bg-brand-soft p-8"
      >
        {used.length === 0 && (
          <span className="px-4 text-ink-muted">Tap the words in order</span>
        )}
        {used.map((word, i) => (
          <button
            key={i}
            type="button"
            className={chip}
            aria-label={`Take back ${word}`}
            onClick={() => onChange(used.filter((_, n) => n !== i).join(" "))}
          >
            {word}
          </button>
        ))}
      </div>
      <div
        role="group"
        aria-label={`Words ${number}`}
        className="flex flex-wrap gap-8"
      >
        {left.map((word, i) => (
          <button
            key={i}
            type="button"
            className={chip}
            onClick={() => onChange([...used, word].join(" "))}
          >
            {word}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Only a guide: after the time the student can still finish, because nobody is examined here. */
function Countdown({ seconds }: { seconds: number }) {
  const [left, setLeft] = useState(seconds);
  useEffect(() => {
    const end = performance.now() + seconds * 1000;
    const tick = setInterval(() => {
      const now = Math.max(0, Math.ceil((end - performance.now()) / 1000));
      setLeft(now);
      if (now === 0) clearInterval(tick);
    }, 250);
    return () => clearInterval(tick);
  }, [seconds]);
  return (
    <p>
      <strong className="text-20 tabular-nums">
        {left > 0
          ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`
          : "Time is over"}
      </strong>
      <span role="status">
        {left === 0 && ". Finish your sentence, then hand in."}
      </span>
    </p>
  );
}

function SpeakingPrompt({
  number,
  item,
  seconds,
  value,
  onChange,
}: {
  number: number;
  item: OpenItem;
  seconds: number;
  value: string;
  onChange: (value: string) => void;
}) {
  const [started, setStarted] = useState(false);
  if (!started && !value)
    return (
      <div className="flex flex-col gap-12">
        <p>
          Prompt {number}. You have {seconds} seconds. Say your answer aloud if
          you can, and write it down.
        </p>
        <div>
          <Button variant="secondary" wide onClick={() => setStarted(true)}>
            Show prompt {number} and start the clock
          </Button>
        </div>
      </div>
    );
  return (
    <div className="flex flex-col gap-12">
      {started && <Countdown seconds={seconds} />}
      <TextArea
        label={`${number}. ${item.prompt}`}
        rows={5}
        maxLength={3000}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

export function DoPractice({
  owner,
  id,
  rev,
  kind,
  seconds,
  items,
}: {
  owner: string;
  id: string;
  rev: number;
  kind: PracticeKind;
  seconds: number | null;
  items: OpenItem[];
}) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft>({ attemptId: "", answers: {} });
  const { errors, pending, run } = useRun();
  const key = draftKey(owner, "practice", `${id}:${rev}`);
  // What was written stays in this tab until it is handed in, also after a reload.
  useEffect(() => {
    const load = () => {
      let kept: Draft | null = null;
      try {
        kept = JSON.parse(sessionStorage.getItem(key) ?? "null");
      } catch {
        // Not ours, or no storage. Begin with nothing.
      }
      setDraft((now) => kept ?? { attemptId: newId(), answers: now.answers });
    };
    load();
  }, [key]);
  const set = (item: string, answer: string) => {
    const next = { ...draft, answers: { ...draft.answers, [item]: answer } };
    setDraft(next);
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Then a reload loses it. Handing in still works.
    }
  };
  const answerOf = (item: OpenItem) => draft.answers[item.id] ?? "";
  return (
    <form
      noValidate
      className="flex max-w-[40rem] flex-col gap-40"
      onSubmit={(event) => {
        event.preventDefault();
        run(
          "",
          () => handInAction(id, { ...draft, rev }),
          () => {
            try {
              sessionStorage.removeItem(key);
            } catch {
              // Nothing was kept.
            }
            router.push(`/my-practice/tries/${draft.attemptId}`);
          },
        );
      }}
    >
      {items.map((item, i) => {
        const field = {
          value: answerOf(item),
          onChange: (value: string) => set(item.id, value),
        };
        if (kind === "speaking")
          return (
            <SpeakingPrompt
              key={item.id}
              number={i + 1}
              item={item}
              seconds={seconds!}
              {...field}
            />
          );
        if (item.words)
          return (
            <div key={item.id} className="flex flex-col gap-8">
              <p className="font-semibold [overflow-wrap:anywhere]">
                {i + 1}. {item.prompt || "Build a sentence"}
              </p>
              <BuildSentence number={i + 1} words={item.words} {...field} />
            </div>
          );
        if (item.choices)
          return (
            <fieldset key={item.id} className="flex flex-col gap-4">
              <legend className="pb-8 font-semibold whitespace-pre-wrap [overflow-wrap:anywhere]">
                {i + 1}. {item.prompt}
              </legend>
              {item.choices.map((choice) => (
                <label
                  key={choice}
                  className="flex min-h-tap cursor-pointer items-center gap-12 rounded-control drawn-line border-control-line bg-surface px-12 py-8 has-checked:border-brand has-checked:bg-brand-soft"
                >
                  <input
                    type="radio"
                    name={item.id}
                    checked={field.value === choice}
                    onChange={() => field.onChange(choice)}
                    className="size-24 flex-none accent-brand"
                  />
                  {choice}
                </label>
              ))}
            </fieldset>
          );
        return (
          <TextField
            key={item.id}
            label={`${i + 1}. ${item.prompt}`}
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            value={field.value}
            onChange={(event) => field.onChange(event.target.value)}
          />
        );
      })}
      <FormError>{errors.form}</FormError>
      <div>
        <Button
          type="submit"
          size="large"
          wide
          pending={pending && "Handing in"}
        >
          Hand in
        </Button>
      </div>
    </form>
  );
}

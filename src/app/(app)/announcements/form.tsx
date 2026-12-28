"use client";

import { useEffect, useRef, useState } from "react";
import { useRun } from "@/app/use-run";
import { Button } from "@/components/ui/button";
import { Select, TextArea, TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { dayText } from "@/lib/dates";
import type { Preview } from "@/modules/announcements";
import { correctAction, previewAction, publishAction } from "./actions";
import { audienceText, forText, INSIDE_ONLY } from "./text";

/** Write, look at it as the readers will see it, then publish. The same form corrects one that is there. */
export function AnnouncementForm({
  places,
  old,
}: {
  places: { everyone: boolean; batches: { id: string; name: string }[] };
  old?: {
    id: string;
    to: string;
    title: string;
    text: string;
    lastDay: string;
    seen: number;
  };
}) {
  const { errors, pending, run } = useRun();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [words, setWords] = useState({
    to:
      old?.to ??
      (!places.everyone && places.batches.length === 1
        ? places.batches[0]!.id
        : ""),
    title: old?.title ?? "",
    text: old?.text ?? "",
    lastDay: old?.lastDay ?? "",
  });
  // One id for this form, so a second press can never publish twice.
  const newId = useRef<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (preview) heading.current?.focus();
  }, [preview]);
  const set = (part: Partial<typeof words>) => setWords({ ...words, ...part });

  if (preview)
    return (
      <div className="flex flex-col gap-24">
        <section
          aria-label="Preview"
          className="flex flex-col gap-12 rounded-panel border border-line bg-surface p-16 [overflow-wrap:anywhere] tablet:p-24"
        >
          <p className="text-ink-muted">
            This is how it will look. It is not published yet.
          </p>
          <h2 ref={heading} tabIndex={-1} className="text-22">
            {preview.title}
          </h2>
          <p className="whitespace-pre-line">{preview.text}</p>
        </section>
        <dl className="flex flex-col gap-12">
          <div>
            <dt className="text-ink-muted">Who will see it</dt>
            <dd className="font-semibold">
              {forText(preview.batchName)}: {audienceText(preview.audience)}
            </dd>
          </div>
          <div>
            <dt className="text-ink-muted">Until when</dt>
            <dd className="font-semibold">
              {preview.lastDay
                ? `${dayText(preview.lastDay)}, the whole day`
                : "Until you take it down"}
            </dd>
          </div>
        </dl>
        <p>{INSIDE_ONLY}</p>
        <FormError>{Object.values(errors).find(Boolean)}</FormError>
        <div className="flex flex-wrap gap-12">
          <Button
            wide
            pending={pending && "Publishing"}
            onClick={() =>
              run(old ? "Corrected" : "Published", () => {
                newId.current ??= crypto.randomUUID();
                return old
                  ? correctAction(old.id, { ...words, seen: old.seen })
                  : publishAction(newId.current, words);
              })
            }
          >
            {old ? "Publish the correction" : "Publish"}
          </Button>
          <Button
            wide
            variant="secondary"
            unavailable={pending}
            onClick={() => setPreview(null)}
          >
            Change it
          </Button>
        </div>
      </div>
    );
  return (
    <form
      noValidate
      className="flex max-w-[40rem] flex-col gap-24"
      onSubmit={(event) => {
        event.preventDefault();
        run("", async () => {
          const result = await previewAction(words);
          if ("errors" in result) return result.errors;
          setPreview(result.preview);
          return {};
        });
      }}
    >
      <Select
        label="Who is it for?"
        value={words.to}
        disabled={!!old}
        hint={old && "This cannot change, because people have read it."}
        error={errors.to}
        onChange={(event) => set({ to: event.target.value })}
      >
        <option value="" disabled>
          Choose
        </option>
        {places.everyone && <option value="everyone">Everyone</option>}
        {places.batches.map((batch) => (
          <option key={batch.id} value={batch.id}>
            {batch.name}
          </option>
        ))}
      </Select>
      <TextField
        label="Title"
        value={words.title}
        maxLength={120}
        error={errors.title}
        onChange={(event) => set({ title: event.target.value })}
      />
      <TextArea
        label="Text"
        rows={7}
        value={words.text}
        maxLength={2000}
        error={errors.text}
        onChange={(event) => set({ text: event.target.value })}
      />
      <TextField
        label="Last day to show it"
        optional
        type="date"
        value={words.lastDay}
        error={errors.lastDay}
        onChange={(event) => set({ lastDay: event.target.value })}
      />
      <p className="text-ink-muted">{INSIDE_ONLY}</p>
      <FormError>{errors.form}</FormError>
      <div>
        <Button wide type="submit" pending={pending && "Checking"}>
          Preview
        </Button>
      </div>
    </form>
  );
}

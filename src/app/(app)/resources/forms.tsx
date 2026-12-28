"use client";

import { useRouter } from "next/navigation";
import { useActionState, useRef, useState, useTransition } from "react";
import type { Errors, FormState } from "@/app/form-state";
import { Button } from "@/components/ui/button";
import { ActionButton, ConfirmButton } from "@/components/ui/confirm-button";
import { Select, TextArea, TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { useToast } from "@/components/ui/toast";
import type { ResourceSection, SectionKind } from "@/modules/resources";
import {
  approveAction,
  archiveResourceAction,
  changeResourceAction,
  createResourceAction,
  describeAction,
  discardAction,
  newVersionAction,
  publishAction,
  removeSectionAction,
  saveSectionAction,
  unpublishAction,
} from "./actions";
import { KIND_TEXT } from "./text";

export function NewResourceForm({
  batches,
}: {
  batches: { id: string; name: string }[];
}) {
  const [{ errors, values }, action, pending] = useActionState(
    createResourceAction,
    {
      errors: {},
      values: {
        batchId: batches.length === 1 ? batches[0]!.id : "",
        title: "",
        level: "",
        description: "",
      },
    } satisfies FormState as FormState,
  );
  return (
    <form action={action} className="flex max-w-[40rem] flex-col gap-24">
      <Select
        key={`batch-${values.batchId}`}
        label="Batch"
        name="batchId"
        defaultValue={values.batchId}
        error={errors.batchId}
      >
        {batches.length !== 1 && <option value="">Choose a batch</option>}
        {batches.map((batch) => (
          <option key={batch.id} value={batch.id}>
            {batch.name}
          </option>
        ))}
      </Select>
      <TextField
        label="Title"
        name="title"
        autoComplete="off"
        defaultValue={values.title}
        error={errors.title}
      />
      <TextField
        label="Level"
        optional
        hint="In your own words, such as Beginners."
        name="level"
        autoComplete="off"
        defaultValue={values.level}
        error={errors.level}
      />
      <TextArea
        label="Describe the lesson"
        optional
        hint="What it is about and the words or rules in it. You can also upload a PDF on the next page."
        name="description"
        rows={8}
        defaultValue={values.description}
        error={errors.description}
      />
      <FormError>{errors.form}</FormError>
      <div>
        <Button type="submit" wide pending={pending && "Saving"}>
          Continue
        </Button>
      </div>
    </form>
  );
}

/** Runs an action, shows what went wrong above the buttons, and says when it worked. */
export function useRun() {
  const [errors, setErrors] = useState<Errors>({});
  const [pending, begin] = useTransition();
  const toast = useToast();
  const run = (
    done: string,
    action: () => Promise<Errors>,
    then?: () => void,
  ) => {
    if (pending) return;
    begin(async () => {
      try {
        const result = await action();
        setErrors(result);
        if (Object.keys(result).length > 0) return;
        if (done) toast(done);
        then?.();
      } catch {
        setErrors({
          form: "It did not arrive. Your words are still here: check the connection and try again.",
        });
      }
    });
  };
  return { errors, pending, run };
}

export function DetailsForm({
  id,
  title,
  level,
}: {
  id: string;
  title: string;
  level: string;
}) {
  const [{ errors, values }, action, pending] = useActionState(
    changeResourceAction.bind(null, id),
    { errors: {}, values: { title, level } } satisfies FormState as FormState,
  );
  return (
    <form action={action} className="flex max-w-[40rem] flex-col gap-24">
      <TextField
        label="Title"
        name="title"
        autoComplete="off"
        defaultValue={values.title}
        error={errors.title}
      />
      <TextField
        label="Level"
        optional
        name="level"
        autoComplete="off"
        defaultValue={values.level}
        error={errors.level}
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

export function DescriptionForm({ id, text }: { id: string; text: string }) {
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState(text);
  const { errors, pending, run } = useRun();
  if (!open)
    return (
      <div>
        <Button variant="secondary" wide onClick={() => setOpen(true)}>
          {text ? "Change the description" : "Describe the lesson"}
        </Button>
      </div>
    );
  return (
    <form
      className="flex max-w-[40rem] flex-col gap-16"
      onSubmit={(event) => {
        event.preventDefault();
        run(
          "Description saved",
          () => describeAction(id, words),
          () => setOpen(false),
        );
      }}
    >
      <TextArea
        label="Describe the lesson"
        rows={8}
        value={words}
        onChange={(event) => setWords(event.target.value)}
      />
      <FormError>{errors.form}</FormError>
      <div className="flex flex-col gap-12 tablet:flex-row">
        <Button type="submit" wide pending={pending && "Saving"}>
          Save the description
        </Button>
        <Button variant="quiet" wide onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

const MAX_MB = 10;

export function PdfUpload({ id, again }: { id: string; again: boolean }) {
  const router = useRouter();
  const field = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function send() {
    if (!file) return setError("Choose a PDF file.");
    if (file.size > MAX_MB * 1024 * 1024)
      return setError(`This file is larger than ${MAX_MB} MB.`);
    setBusy(true);
    setError(undefined);
    try {
      const response = await fetch(`/api/resources/${id}/pdf`, {
        method: "POST",
        headers: {
          "Content-Type": "application/pdf",
          "X-File-Name": encodeURIComponent(file.name),
        },
        body: file,
      });
      const answer = (await response.json()) as { error?: string };
      if (answer.error) setError(answer.error);
      else {
        toast("PDF saved");
        setFile(null);
        if (field.current) field.current.value = "";
        router.refresh();
      }
    } catch {
      setError("The file did not arrive. Check the connection and try again.");
    }
    setBusy(false);
  }
  return (
    <form
      className="flex max-w-[40rem] flex-col gap-16"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) void send();
      }}
    >
      <TextField
        ref={field}
        label={again ? "Use another PDF" : "Upload a PDF"}
        hint={`At most ${MAX_MB} MB and 60 pages. Do not upload a list of students or other private papers.`}
        type="file"
        accept="application/pdf,.pdf"
        onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        error={error}
      />
      <div>
        <Button
          type="submit"
          variant="secondary"
          wide
          pending={busy && "Reading the PDF"}
        >
          Upload
        </Button>
      </div>
    </form>
  );
}

type Line = { id: string | null; text: string; more: string };
const EMPTY_LINE: Line = { id: null, text: "", more: "" };

export function SectionForm({
  id,
  section,
  onClose,
}: {
  id: string;
  /** Left out for a new one. */
  section?: ResourceSection;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<SectionKind>(section?.kind ?? "vocabulary");
  const [title, setTitle] = useState(section?.title ?? KIND_TEXT.vocabulary);
  const [lines, setLines] = useState<Line[]>(
    section?.items.length
      ? section.items.map(({ id, text, more }) => ({ id, text, more }))
      : [EMPTY_LINE],
  );
  const { errors, pending, run } = useRun();
  const change = (at: number, next: Partial<Line>) =>
    setLines(lines.map((line, i) => (i === at ? { ...line, ...next } : line)));
  return (
    <form
      className="flex max-w-[40rem] flex-col gap-24"
      onSubmit={(event) => {
        event.preventDefault();
        run(
          "Section saved",
          () =>
            saveSectionAction(id, {
              key: section?.key ?? null,
              rev: section?.rev ?? 0,
              kind,
              title,
              items: lines,
            }),
          onClose,
        );
      }}
    >
      {!section && (
        <Select
          label="Kind of section"
          value={kind}
          onChange={(event) => {
            const next = event.target.value as SectionKind;
            if (title === KIND_TEXT[kind]) setTitle(KIND_TEXT[next]);
            setKind(next);
          }}
        >
          {Object.entries(KIND_TEXT).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </Select>
      )}
      <TextField
        label="Heading"
        autoComplete="off"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        error={errors.title}
      />
      <ol className="flex flex-col gap-24">
        {lines.map((line, i) => (
          <li
            key={i}
            className="flex flex-col gap-12 border-t border-line pt-16"
          >
            <TextArea
              label={`Item ${i + 1}`}
              rows={2}
              maxLength={1000}
              value={line.text}
              onChange={(event) => change(i, { text: event.target.value })}
            />
            <TextArea
              label={`Meaning, example or hint for item ${i + 1}`}
              optional
              rows={2}
              maxLength={2000}
              value={line.more}
              onChange={(event) => change(i, { more: event.target.value })}
            />
            <div>
              <Button
                variant="quiet"
                onClick={() => setLines(lines.filter((_, at) => at !== i))}
              >
                Remove item {i + 1}
              </Button>
            </div>
          </li>
        ))}
      </ol>
      <div>
        <Button
          variant="secondary"
          onClick={() => setLines([...lines, EMPTY_LINE])}
        >
          Add an item
        </Button>
      </div>
      <FormError>{errors.form ?? errors.items}</FormError>
      <div className="flex flex-col gap-12 tablet:flex-row">
        <Button type="submit" wide pending={pending && "Saving"}>
          Save the section
        </Button>
        <Button variant="quiet" wide onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function RemoveSection({
  id,
  section,
}: {
  id: string;
  section: ResourceSection;
}) {
  return (
    <ConfirmButton
      text="Remove section"
      busy="Removing"
      title={`Remove "${section.title}"?`}
      keep="Keep it"
      action={() => removeSectionAction(id, section.key, section.rev)}
    >
      Only this section leaves the draft. The others stay.
    </ConfirmButton>
  );
}

export const ApproveButton = ({ id, seen }: { id: string; seen: string }) => (
  <ActionButton
    text="Approve this version"
    busy="Approving"
    variant="primary"
    action={() => approveAction(id, seen)}
  />
);

export const DiscardButton = ({ id }: { id: string }) => (
  <ConfirmButton
    text="Discard this draft"
    busy="Discarding"
    title="Discard this draft?"
    keep="Keep it"
    action={() => discardAction(id)}
  >
    Students keep what is published. The draft stays in the list of versions,
    but cannot be changed or used any more.
  </ConfirmButton>
);

export const NewVersionButton = ({ id }: { id: string }) => (
  <ActionButton
    text="Start a new version"
    busy="Copying"
    action={() => newVersionAction(id)}
  />
);

export function PublishForm({
  id,
  batchName,
  fileName,
  text,
}: {
  id: string;
  batchName: string;
  /** Null when there is no PDF to share. */
  fileName: string | null;
  text: string;
}) {
  const [withFile, setWithFile] = useState(false);
  return (
    <div className="flex flex-col gap-12">
      {fileName && (
        <label className="flex min-h-tap items-center gap-8">
          <input
            type="checkbox"
            checked={withFile}
            onChange={(event) => setWithFile(event.target.checked)}
            className="size-24 flex-none accent-brand"
          />
          Students may open {fileName} too
        </label>
      )}
      <ActionButton
        text={`${text} to ${batchName}`}
        busy="Publishing"
        variant="primary"
        action={() => publishAction(id, withFile)}
      />
    </div>
  );
}

export const UnpublishButton = ({ id }: { id: string }) => (
  <ConfirmButton
    text="Take it away from students"
    busy="Taking it away"
    title="Take it away from students?"
    keep="Leave it"
    action={() => unpublishAction(id)}
  >
    Students can no longer open it or its PDF. Nothing is deleted, and you can
    publish it again.
  </ConfirmButton>
);

export const ArchiveButton = ({
  id,
  archived,
}: {
  id: string;
  archived: boolean;
}) =>
  archived ? (
    <ActionButton
      text="Restore this material"
      busy="Restoring"
      action={() => archiveResourceAction(id, false)}
    />
  ) : (
    <ConfirmButton
      text="Archive this material"
      busy="Archiving"
      title="Archive this material?"
      keep="Keep it"
      action={() => archiveResourceAction(id, true)}
    >
      It leaves your lists, and students can no longer open it. You can restore
      it.
    </ConfirmButton>
  );

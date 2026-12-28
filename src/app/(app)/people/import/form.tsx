"use client";

import { useActionState, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { TextArea } from "@/components/ui/field";
import { RowList } from "@/components/ui/person-row";
import { dayText } from "@/lib/dates";
import { plainLines } from "@/lib/lines";
import { NO_ANSWER, orNoAnswer } from "@/lib/no-answer";
import type { ImportRow } from "@/modules/people";
import { count } from "../../batches/text";
import { importAction, type ImportState } from "./actions";

export function ImportForm() {
  const [text, setLines] = useState("");
  const [state, action, pending] = useActionState<ImportState, FormData>(
    (state, form) =>
      orNoAnswer(
        () => importAction(state, form),
        () => ({ text, error: NO_ANSWER }),
      ),
    { text: "" },
  );
  const setText = (next: string) => setLines(plainLines(next));
  const [fileError, setFileError] = useState("");

  if (state.saved !== undefined)
    return (
      <div className="flex max-w-[32rem] flex-col items-start gap-24">
        <h2 className="text-22">{count(state.saved, "student")} added</h2>
        <p>
          Nobody is invited yet. Open each record to make their invitation link,
          or add them to a batch first.
        </p>
        <ButtonLink href="/people">See everyone</ButtonLink>
      </div>
    );

  /** A new list makes the old preview wrong, so it disappears as soon as the text differs. */
  const check = state.text === text ? state.check : undefined;
  const bad = check?.rows.filter((row) => row.errors.length > 0) ?? [];
  return (
    <div className="flex flex-col gap-40">
      <form action={action} className="flex max-w-[48rem] flex-col gap-24">
        <div className="flex flex-col gap-8">
          <label htmlFor="file" className="font-semibold">
            CSV file
            <span className="font-normal text-ink-muted"> (optional)</span>
          </label>
          <input
            id="file"
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            aria-describedby="file-error"
            className="min-h-control w-full rounded-control drawn-line border-control-line bg-surface p-8"
            onChange={async (event) => {
              const file = event.target.files?.[0];
              if (!file) return;
              setFileError("");
              if (file.size > 400_000)
                setFileError("This file is too large. Import it in parts.");
              else
                await file
                  .text()
                  .then(setText, () =>
                    setFileError("This file could not be read. Try again."),
                  );
            }}
          />
          <p id="file-error" role="alert" className="text-error empty:hidden">
            {fileError}
          </p>
        </div>
        <TextArea
          label="Or paste the rows here"
          hint="Copy them from your spreadsheet, with the headings: Name, Email, Phone, Date of birth, Parent name, Parent phone. Dates are day first, such as 25/03/2010."
          name="text"
          rows={8}
          value={text}
          onChange={(event) => setText(event.target.value)}
          error={state.text === text ? state.error : undefined}
        />
        <div>
          <Button
            type="submit"
            wide
            variant={check?.ready ? "secondary" : "primary"}
            pending={pending && !check && "Checking"}
          >
            Check the list
          </Button>
        </div>
      </form>

      {check && (
        <section aria-labelledby="preview" className="flex flex-col gap-16">
          <h2 id="preview" className="text-22">
            {bad.length > 0
              ? `${bad.length} of ${count(check.rows.length, "row")} must be corrected`
              : `${count(check.rows.length, "student")} ready to add`}
          </h2>
          <p role="status">
            {bad.length > 0
              ? "Nothing is saved. Correct these rows in the list above, or take them out, and check again."
              : "Nothing is saved yet. Look at the dates and names, then add them."}
          </p>
          {check.ready && (
            <form action={action}>
              <input type="hidden" name="text" value={state.text} />
              <input type="hidden" name="step" value="save" />
              <Button type="submit" wide pending={pending && "Adding"}>
                Add {count(check.rows.length, "student")}
              </Button>
            </form>
          )}
          <RowList>
            {[...bad, ...check.rows.filter((row) => !bad.includes(row))].map(
              (row) => (
                <Row key={row.line} row={row} />
              ),
            )}
          </RowList>
        </section>
      )}
    </div>
  );
}

const Row = ({ row }: { row: ImportRow }) => (
  <li className="flex flex-col gap-4 py-12 [overflow-wrap:anywhere]">
    <div className="flex flex-wrap items-center gap-x-12 gap-y-4">
      <span className="text-ink-muted">Line {row.line}</span>
      <strong>{row.name || "No name"}</strong>
      {row.errors.length > 0 && <Badge>Correct this</Badge>}
    </div>
    <p className="text-ink-muted">
      {[
        row.email || "No email",
        row.phone || "No phone",
        row.dateOfBirth && `Born ${dayText(row.dateOfBirth)}`,
      ]
        .filter(Boolean)
        .join(" · ")}
    </p>
    {row.errors.map((error) => (
      <p key={error} className="font-semibold text-error">
        {error}
      </p>
    ))}
    {row.notes.map((note) => (
      <p key={note}>{note}</p>
    ))}
  </li>
);

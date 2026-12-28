"use client";

import { useState } from "react";
import { useRun } from "@/app/use-run";
import { Button } from "@/components/ui/button";
import { ActionButton } from "@/components/ui/confirm-button";
import { Select, TextArea, TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import type { TaskBatch, TaskInput } from "@/modules/practice";
import type { PracticeKind } from "@/modules/practice/rules";
import {
  archivePracticeAction,
  assignPracticeAction,
  endAssignmentAction,
  openPracticeAction,
  savePracticeAction,
} from "./actions";
import { PRACTICE_KIND_TEXT } from "./text";

const FORM = "flex max-w-[40rem] flex-col gap-24";
type Item = TaskInput["items"][number];
const EMPTY: Item = {
  id: null,
  prompt: "",
  choices: ["", "", ""],
  correct: null,
  accepted: "",
  example: "",
  explanation: "",
};
const MOST: Record<PracticeKind, number> = {
  sentence: 10,
  grammar: 10,
  vocabulary: 10,
  speaking: 3,
};

export function PracticeForm({
  where,
  task,
  topics,
  topic = "",
}: {
  where: { courseId: string } | { id: string; rev: number };
  /** Left out for a new one. */
  task?: TaskInput;
  topics: string[];
  /** Filled in when it comes from a quiz. */
  topic?: string;
}) {
  const [values, setValues] = useState<TaskInput>(
    task ?? {
      kind: "grammar",
      title: "",
      topic,
      seconds: "60",
      items: [EMPTY],
    },
  );
  const { errors, pending, run } = useRun();
  const { kind, items } = values;
  const setItem = (at: number, next: Partial<Item>) =>
    setValues({
      ...values,
      items: items.map((item, i) => (i === at ? { ...item, ...next } : item)),
    });
  return (
    <form
      className={FORM}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        run("", () => savePracticeAction(where, values));
      }}
    >
      {!task && (
        <Select
          label="Kind of practice"
          value={kind}
          onChange={(event) => {
            const next = event.target.value as PracticeKind;
            setValues({
              ...values,
              kind: next,
              items: items.slice(0, MOST[next]),
            });
          }}
        >
          {Object.entries(PRACTICE_KIND_TEXT).map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </Select>
      )}
      <TextField
        label="Title"
        autoComplete="off"
        value={values.title}
        onChange={(event) =>
          setValues({ ...values, title: event.target.value })
        }
        error={errors.title}
      />
      <TextField
        label="Topic"
        hint="Use the same words as in quizzes, so that this practice can be suggested."
        list="practice-topics"
        autoComplete="off"
        value={values.topic}
        onChange={(event) =>
          setValues({ ...values, topic: event.target.value })
        }
        error={errors.topic}
      />
      <datalist id="practice-topics">
        {topics.map((one) => (
          <option key={one} value={one} />
        ))}
      </datalist>
      {kind === "speaking" && (
        <TextField
          label="Seconds for each prompt"
          inputMode="numeric"
          autoComplete="off"
          value={values.seconds}
          onChange={(event) =>
            setValues({ ...values, seconds: event.target.value })
          }
          error={errors.seconds}
        />
      )}
      {items.map((item, i) => {
        const error = (field: string) => errors[`items.${i}.${field}`];
        const name = kind === "speaking" ? "Prompt" : "Question";
        return (
          <fieldset
            key={i}
            className="flex flex-col gap-16 rounded-panel drawn-line border-line bg-surface p-16"
          >
            <legend className="sr-only">
              {name} {i + 1}
            </legend>
            <TextArea
              label={kind === "sentence" ? `Hint ${i + 1}` : `${name} ${i + 1}`}
              optional={kind === "sentence"}
              rows={2}
              value={item.prompt}
              onChange={(event) => setItem(i, { prompt: event.target.value })}
              error={error("prompt")}
            />
            {kind === "vocabulary" && (
              <div className="flex flex-col gap-12">
                <p>Choices. Mark the right one.</p>
                {item.choices.map((choice, at) => (
                  <div key={at} className="flex items-center gap-12">
                    <label className="flex min-h-tap min-w-tap items-center justify-center">
                      <input
                        type="radio"
                        name={`correct-${i}`}
                        checked={item.correct === at}
                        onChange={() => setItem(i, { correct: at })}
                        aria-label={`Question ${i + 1}, choice ${at + 1} is right`}
                        className="size-24 accent-brand"
                      />
                    </label>
                    <input
                      aria-label={`Question ${i + 1}, choice ${at + 1}`}
                      autoComplete="off"
                      maxLength={200}
                      value={choice}
                      onChange={(event) =>
                        setItem(i, {
                          choices: item.choices.map((old, n) =>
                            n === at ? event.target.value : old,
                          ),
                        })
                      }
                      className="min-h-control w-full rounded-control drawn-line border-control-line bg-surface px-12 text-16"
                    />
                  </div>
                ))}
                {(error("choices") ?? error("correct")) && (
                  <p className="text-error">
                    {error("choices") ?? error("correct")}
                  </p>
                )}
              </div>
            )}
            {(kind === "sentence" || kind === "grammar") && (
              <TextArea
                label={`Right answer ${i + 1}`}
                hint={
                  kind === "sentence"
                    ? "Students get its words in mixed order. Another right order goes on a new line."
                    : "Write every answer you accept, each on its own line."
                }
                rows={2}
                value={item.accepted}
                onChange={(event) =>
                  setItem(i, { accepted: event.target.value })
                }
                error={error("accepted")}
              />
            )}
            {kind === "speaking" && (
              <TextArea
                label={`Example answer ${i + 1}`}
                hint="Students compare their answer with it."
                rows={3}
                value={item.example}
                onChange={(event) =>
                  setItem(i, { example: event.target.value })
                }
                error={error("example")}
              />
            )}
            <TextField
              label={`Explanation ${i + 1}`}
              optional
              autoComplete="off"
              value={item.explanation}
              onChange={(event) =>
                setItem(i, { explanation: event.target.value })
              }
              error={error("explanation")}
            />
            {items.length > 1 && (
              <div>
                <Button
                  variant="quiet"
                  onClick={() =>
                    setValues({
                      ...values,
                      items: items.filter((_, n) => n !== i),
                    })
                  }
                >
                  Remove<span className="sr-only"> number {i + 1}</span>
                </Button>
              </div>
            )}
          </fieldset>
        );
      })}
      {items.length < MOST[kind] && (
        <div>
          <Button
            variant="secondary"
            wide
            onClick={() => setValues({ ...values, items: [...items, EMPTY] })}
          >
            Add another
          </Button>
        </div>
      )}
      <FormError>
        {errors.form ??
          errors.items ??
          (Object.values(errors).some(Boolean)
            ? "Something is missing. Look at the fields above."
            : undefined)}
      </FormError>
      <div>
        <Button type="submit" wide pending={pending && "Saving"}>
          Save
        </Button>
      </div>
    </form>
  );
}

export const OpenPractice = ({
  id,
  opened,
  course,
}: {
  id: string;
  opened: boolean;
  course: string;
}) => (
  <ActionButton
    text={opened ? "Stop offering it" : `Offer it to everyone in ${course}`}
    busy="Saving"
    action={() => openPracticeAction(id, !opened)}
  />
);
export const ArchivePractice = ({
  id,
  archived,
}: {
  id: string;
  archived: boolean;
}) => (
  <ActionButton
    text={archived ? "Restore this practice" : "Archive this practice"}
    busy="Saving"
    action={() => archivePracticeAction(id, !archived)}
  />
);
export const EndAssignment = ({
  id,
  assignmentId,
}: {
  id: string;
  assignmentId: string;
}) => (
  <ActionButton
    text="Take back"
    busy="Saving"
    action={() => endAssignmentAction(id, assignmentId)}
  />
);

export function AssignForm({
  id,
  batches,
}: {
  id: string;
  batches: TaskBatch[];
}) {
  const [batchId, setBatchId] = useState(batches[0]!.id);
  const EMPTY = { studentId: "", dueOn: "", note: "" };
  const [values, setValues] = useState(EMPTY);
  const { errors, pending, run } = useRun();
  const batch = batches.find((one) => one.id === batchId)!;
  return (
    <form
      className={FORM}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        run(
          "Given",
          () => assignPracticeAction(id, { ...values, batchId }),
          () => setValues(EMPTY),
        );
      }}
    >
      {batches.length > 1 && (
        <Select
          label="Batch"
          value={batchId}
          onChange={(event) => {
            setBatchId(event.target.value);
            setValues({ ...values, studentId: "" });
          }}
          error={errors.batchId}
        >
          {batches.map((one) => (
            <option key={one.id} value={one.id}>
              {one.name}
            </option>
          ))}
        </Select>
      )}
      <Select
        label="Who?"
        value={values.studentId}
        onChange={(event) =>
          setValues({ ...values, studentId: event.target.value })
        }
      >
        <option value="">Everyone in {batch.name}</option>
        {batch.students.map((student) => (
          <option key={student.id} value={student.id}>
            {student.name}
          </option>
        ))}
      </Select>
      <TextField
        label="By which day?"
        optional
        type="date"
        value={values.dueOn}
        onChange={(event) =>
          setValues({ ...values, dueOn: event.target.value })
        }
        error={errors.dueOn}
      />
      <TextField
        label="Words for the student"
        optional
        autoComplete="off"
        value={values.note}
        onChange={(event) => setValues({ ...values, note: event.target.value })}
        error={errors.note}
      />
      <FormError>{errors.form}</FormError>
      <div>
        <Button type="submit" wide pending={pending && "Saving"}>
          Give this practice
        </Button>
      </div>
    </form>
  );
}

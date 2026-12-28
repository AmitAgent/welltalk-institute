"use client";

import { useState } from "react";
import { useRun } from "@/app/use-run";
import { Button } from "@/components/ui/button";
import { ActionButton, ConfirmButton } from "@/components/ui/confirm-button";
import { Select, TextArea, TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import type {
  Difficulty,
  QuestionKind,
  Result,
} from "@/modules/quizzes/results";
import type { QuestionInput } from "@/modules/quizzes/questions";
import { count } from "../batches/text";
import {
  addOralAction,
  allowAttemptAction,
  archiveQuestionAction,
  archiveQuizAction,
  changeTimesAction,
  closeQuizAction,
  createQuizAction,
  markAnswerAction,
  pickAgainAction,
  publishQuizAction,
  saveQuestionAction,
  withdrawOralAction,
} from "./actions";
import { DIFFICULTY_TEXT, KIND_TEXT, RESULT_TEXT } from "./text";

const FORM = "flex max-w-[40rem] flex-col gap-24";
const options = (texts: Record<string, string>) =>
  Object.entries(texts).map(([value, text]) => (
    <option key={value} value={value}>
      {text}
    </option>
  ));

/** One line of the bank: how many questions of this topic and difficulty there are. */
export type Supply = {
  topic: string;
  difficulty: Difficulty;
  open: boolean;
  have: number;
};

export function NewQuizForm({
  batchId,
  opensAt,
  closesAt,
  supply,
}: {
  batchId: string;
  opensAt: string;
  closesAt: string;
  supply: Supply[];
}) {
  const [values, setValues] = useState({
    title: "",
    minutes: "5",
    opensAt,
    closesAt,
    sets: "1",
  });
  const [counts, setCounts] = useState<Record<number, string>>({});
  const { errors, pending, run } = useRun();
  const field = (name: keyof typeof values) => ({
    value: values[name],
    onChange: (event: { target: { value: string } }) =>
      setValues({ ...values, [name]: event.target.value }),
    error: errors[name],
  });
  const total = supply.reduce((sum, _, i) => sum + Number(counts[i] || 0), 0);
  return (
    <form
      className={FORM}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        run("", () =>
          createQuizAction(batchId, {
            ...values,
            parts: supply.map(({ topic, difficulty, open }, i) => ({
              topic,
              difficulty,
              open,
              count: Math.max(0, Math.trunc(Number(counts[i] || 0)) || 0),
            })),
          }),
        );
      }}
    >
      <TextField label="Title" autoComplete="off" {...field("title")} />
      <TextField
        label="Minutes to answer"
        inputMode="numeric"
        autoComplete="off"
        {...field("minutes")}
      />
      <div className="grid grid-cols-1 gap-24 tablet:grid-cols-2">
        <TextField label="Opens" type="datetime-local" {...field("opensAt")} />
        <TextField
          label="Closes"
          type="datetime-local"
          hint="Answers are shown to students after this."
          {...field("closesAt")}
        />
      </div>
      <Select
        label="Different sets"
        hint="Neighbours then get other questions about the same topics, as difficult as each other."
        {...field("sets")}
      >
        <option value="1">One set for everyone</option>
        <option value="2">2 sets</option>
        <option value="3">3 sets</option>
        <option value="4">4 sets</option>
      </Select>
      <fieldset className="flex flex-col gap-12">
        <legend className="pb-8 font-semibold">
          How many questions in each set?
        </legend>
        <ul className="divide-y divide-line border-y border-line">
          {supply.map((one, i) => (
            <li key={i} className="flex items-end justify-between gap-16 py-12">
              <p className="min-w-0 [overflow-wrap:anywhere]">
                <strong>{one.topic}</strong>
                <br />
                <span className="text-ink-muted">
                  {DIFFICULTY_TEXT[one.difficulty]},{" "}
                  {one.open ? "written, you mark them" : "marked by WellTalk"}.{" "}
                  {one.have} in the bank.
                </span>
              </p>
              <input
                aria-label={`${one.topic}, ${DIFFICULTY_TEXT[one.difficulty]}, ${one.open ? "written" : "choice"}: how many`}
                inputMode="numeric"
                autoComplete="off"
                value={counts[i] ?? ""}
                placeholder="0"
                onChange={(event) =>
                  setCounts({ ...counts, [i]: event.target.value })
                }
                className="min-h-control w-[5rem] flex-none rounded-control drawn-line border-control-line bg-surface px-12 text-center text-16 placeholder:text-ink-muted"
              />
            </li>
          ))}
        </ul>
        <p>{count(total, "question")} in each set</p>
      </fieldset>
      <FormError>{errors.form ?? errors.parts ?? errors.batchId}</FormError>
      <div>
        <Button type="submit" wide pending={pending && "Picking the questions"}>
          Make a draft
        </Button>
      </div>
    </form>
  );
}

const EMPTY_QUESTION: QuestionInput = {
  kind: "mcq",
  topic: "",
  difficulty: "easy",
  prompt: "",
  choices: ["", "", "", ""],
  correct: null,
  example: "",
  explanation: "",
};
const CHOICES: QuestionKind[] = ["mcq", "true_false", "vocabulary"];

export function QuestionForm({
  where,
  question,
  topics,
}: {
  where: { courseId: string } | { id: string };
  /** Left out for a new one. */
  question?: QuestionInput;
  topics: string[];
}) {
  const [values, setValues] = useState<QuestionInput>(
    question
      ? {
          ...question,
          choices: [...question.choices, "", "", "", ""].slice(
            0,
            Math.max(4, question.choices.length),
          ),
        }
      : EMPTY_QUESTION,
  );
  const { errors, pending, run } = useRun();
  const set = (next: Partial<QuestionInput>) =>
    setValues({ ...values, ...next });
  const field = (name: "topic" | "prompt" | "example" | "explanation") => ({
    value: values[name],
    onChange: (event: { target: { value: string } }) =>
      set({ [name]: event.target.value }),
    error: errors[name],
  });
  const trueFalse = values.kind === "true_false";
  const choices = trueFalse ? ["True", "False"] : values.choices;
  const save = (another: boolean) =>
    run(
      another ? "Question added" : "",
      () => saveQuestionAction(where, values, another),
      // The topic, kind and difficulty stay for the next one.
      () =>
        set({
          prompt: "",
          choices: EMPTY_QUESTION.choices,
          correct: null,
          example: "",
          explanation: "",
        }),
    );
  return (
    <form
      className={FORM}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save(false);
      }}
    >
      <Select
        label="Kind of question"
        value={values.kind}
        onChange={(event) =>
          set({ kind: event.target.value as QuestionKind, correct: null })
        }
        error={errors.kind}
      >
        {options(KIND_TEXT)}
      </Select>
      <TextField
        label="Topic"
        hint="What it checks. Results are shown by topic, so use the same words again."
        list="topics"
        autoComplete="off"
        {...field("topic")}
      />
      <datalist id="topics">
        {topics.map((topic) => (
          <option key={topic} value={topic} />
        ))}
      </datalist>
      <Select
        label="How difficult?"
        value={values.difficulty}
        onChange={(event) =>
          set({ difficulty: event.target.value as Difficulty })
        }
      >
        {options(DIFFICULTY_TEXT)}
      </Select>
      <TextArea label="Question" rows={3} {...field("prompt")} />
      {CHOICES.includes(values.kind) ? (
        <fieldset className="flex flex-col gap-12">
          <legend className="pb-8 font-semibold">
            {trueFalse ? "Which one is right?" : "Choices. Mark the right one."}
          </legend>
          {choices.map((choice, i) => (
            <div key={i} className="flex items-center gap-12">
              <label className="flex min-h-tap min-w-tap items-center justify-center">
                <input
                  type="radio"
                  name="correct"
                  checked={values.correct === i}
                  onChange={() => set({ correct: i })}
                  aria-label={
                    trueFalse
                      ? `${choice} is right`
                      : `Choice ${i + 1} is right`
                  }
                  className="size-24 accent-brand"
                />
              </label>
              {trueFalse ? (
                choice
              ) : (
                <input
                  aria-label={`Choice ${i + 1}`}
                  autoComplete="off"
                  maxLength={200}
                  value={choice}
                  onChange={(event) =>
                    set({
                      choices: choices.map((old, at) =>
                        at === i ? event.target.value : old,
                      ),
                    })
                  }
                  className="min-h-control w-full rounded-control drawn-line border-control-line bg-surface px-12 text-16"
                />
              )}
            </div>
          ))}
          {(errors.choices ?? errors.correct) && (
            <p className="text-error">{errors.choices ?? errors.correct}</p>
          )}
        </fieldset>
      ) : (
        <TextArea
          label="Example of a good answer"
          optional
          hint="Students see it after the quiz has closed."
          rows={2}
          {...field("example")}
        />
      )}
      <TextArea
        label="Explanation"
        optional
        hint="Students see it after the quiz has closed."
        rows={2}
        {...field("explanation")}
      />
      <FormError>{errors.form}</FormError>
      <div className="flex flex-col gap-12 tablet:flex-row">
        <Button type="submit" wide pending={pending && "Saving"}>
          Save
        </Button>
        {!question && (
          <Button
            variant="secondary"
            wide
            pending={pending && "Saving"}
            onClick={() => save(true)}
          >
            Save and write another
          </Button>
        )}
      </div>
    </form>
  );
}

export const ArchiveQuestion = ({
  id,
  archived,
}: {
  id: string;
  archived: boolean;
}) => (
  <ActionButton
    text={archived ? "Restore this question" : "Archive this question"}
    busy="Saving"
    action={() => archiveQuestionAction(id, !archived)}
  />
);

export const PickAgain = ({ id }: { id: string }) => (
  <ActionButton
    text="Pick other questions"
    busy="Picking"
    action={() => pickAgainAction(id)}
  />
);
export const PublishQuiz = ({ id, batch }: { id: string; batch: string }) => (
  <ActionButton
    text={`Publish to ${batch}`}
    busy="Publishing"
    variant="primary"
    action={() => publishQuizAction(id)}
  />
);
export const CloseQuiz = ({ id }: { id: string }) => (
  <ConfirmButton
    text="Close it now"
    busy="Closing"
    title="Close this quiz now?"
    keep="Leave it open"
    action={() => closeQuizAction(id)}
  >
    Everyone who is still writing stops now, and what they saved counts.
    Students can then see the answers, so it cannot be opened again.
  </ConfirmButton>
);
export const ArchiveQuiz = ({ id }: { id: string }) => (
  <ConfirmButton
    text="Archive this quiz"
    busy="Archiving"
    title="Archive this quiz?"
    keep="Keep it"
    action={() => archiveQuizAction(id)}
  >
    It leaves your lists and those of your students, and cannot be restored
    here. Nothing is deleted.
  </ConfirmButton>
);

export function TimesForm({
  id,
  opensAt,
  closesAt,
  isOpen,
}: {
  id: string;
  opensAt: string;
  closesAt: string;
  isOpen: boolean;
}) {
  const [times, setTimes] = useState({ opensAt, closesAt });
  const { errors, pending, run } = useRun();
  return (
    <form
      className={FORM}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        run("Times saved", () => changeTimesAction(id, times));
      }}
    >
      {!isOpen && (
        <TextField
          label="Opens"
          type="datetime-local"
          value={times.opensAt}
          onChange={(event) =>
            setTimes({ ...times, opensAt: event.target.value })
          }
          error={errors.opensAt}
        />
      )}
      <TextField
        label="Closes"
        type="datetime-local"
        value={times.closesAt}
        onChange={(event) =>
          setTimes({ ...times, closesAt: event.target.value })
        }
        error={errors.closesAt}
      />
      <FormError>{errors.form}</FormError>
      <div>
        <Button
          type="submit"
          variant="secondary"
          wide
          pending={pending && "Saving"}
        >
          Save the times
        </Button>
      </div>
    </form>
  );
}

/** A button that opens a small form asking why. */
function WithReason({
  open: openText,
  send,
  done,
  label,
  action,
}: {
  open: string;
  send: string;
  done: string;
  label: string;
  action: (reason: string) => Promise<Record<string, string | undefined>>;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const { errors, pending, run } = useRun();
  if (!open)
    return (
      <div>
        <Button variant="secondary" wide onClick={() => setOpen(true)}>
          {openText}
        </Button>
      </div>
    );
  return (
    <form
      className="flex max-w-[40rem] flex-col gap-16"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        run(
          done,
          () => action(reason),
          () => setOpen(false),
        );
      }}
    >
      <TextField
        label={label}
        autoComplete="off"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        error={errors.reason}
      />
      <FormError>{errors.form}</FormError>
      <div className="flex flex-col gap-12 tablet:flex-row">
        <Button type="submit" wide pending={pending && "Saving"}>
          {send}
        </Button>
        <Button variant="quiet" wide onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export const AllowAttempt = ({
  id,
  studentId,
}: {
  id: string;
  studentId: string;
}) => (
  <WithReason
    open="Allow another try"
    send="Allow it"
    done="Another try allowed"
    label="Why?"
    action={(reason) => allowAttemptAction(id, studentId, reason)}
  />
);
export const WithdrawOral = ({
  batchId,
  id,
}: {
  batchId: string;
  id: string;
}) => (
  <WithReason
    open="Strike out"
    send="Strike it out"
    done="Struck out"
    label="What was wrong?"
    action={(reason) => withdrawOralAction(batchId, id, reason)}
  />
);

export function MarkForm({
  quizId,
  attemptId,
  questionId,
  mark,
}: {
  quizId: string;
  attemptId: string;
  questionId: string;
  mark: { version: number; result: Result; comment: string } | null;
}) {
  const [open, setOpen] = useState(!mark);
  const [result, setResult] = useState<Result | "">("");
  const [comment, setComment] = useState(mark?.comment ?? "");
  const [reason, setReason] = useState("");
  const { errors, pending, run } = useRun();
  if (!open)
    return (
      <div>
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Change this mark
        </Button>
      </div>
    );
  return (
    <form
      className="flex max-w-[40rem] flex-col gap-16"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        run("Marked", () =>
          markAnswerAction(quizId, {
            attemptId,
            questionId,
            result: result as Result,
            comment,
            reason,
            seen: mark?.version ?? 0,
          }),
        );
      }}
    >
      <Select
        label="Your mark"
        value={result}
        onChange={(event) => setResult(event.target.value as Result)}
        error={errors.result}
      >
        <option value="">Choose one</option>
        {options(RESULT_TEXT)}
      </Select>
      <TextField
        label="Words for the student"
        optional
        autoComplete="off"
        maxLength={500}
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        error={errors.comment}
      />
      {mark && (
        <TextField
          label="Why do you change it?"
          hint="Only teachers see this."
          autoComplete="off"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          error={errors.reason}
        />
      )}
      <FormError>{errors.form}</FormError>
      <div>
        <Button type="submit" wide pending={pending && "Saving"}>
          Save the mark
        </Button>
      </div>
    </form>
  );
}

export function OralForm({
  batchId,
  students,
  topics,
}: {
  batchId: string;
  students: { id: string; name: string }[];
  topics: string[];
}) {
  const EMPTY = { studentId: "", question: "", result: "" as Result | "" };
  const [topic, setTopic] = useState("");
  const [values, setValues] = useState(EMPTY);
  const { errors, pending, run } = useRun();
  return (
    <form
      className={FORM}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        run(
          "Saved",
          () =>
            addOralAction(batchId, {
              ...values,
              topic,
              result: values.result as Result,
            }),
          // The topic stays, because the next student is often asked about the same.
          () => setValues(EMPTY),
        );
      }}
    >
      <Select
        label="Student"
        value={values.studentId}
        onChange={(event) =>
          setValues({ ...values, studentId: event.target.value })
        }
        error={errors.studentId}
      >
        <option value="">Choose a student</option>
        {students.map((student) => (
          <option key={student.id} value={student.id}>
            {student.name}
          </option>
        ))}
      </Select>
      <TextField
        label="Topic"
        list="oral-topics"
        autoComplete="off"
        value={topic}
        onChange={(event) => setTopic(event.target.value)}
        error={errors.topic}
      />
      <datalist id="oral-topics">
        {topics.map((one) => (
          <option key={one} value={one} />
        ))}
      </datalist>
      <TextField
        label="What did you ask?"
        optional
        autoComplete="off"
        value={values.question}
        onChange={(event) =>
          setValues({ ...values, question: event.target.value })
        }
        error={errors.question}
      />
      <Select
        label="How was the answer?"
        value={values.result}
        onChange={(event) =>
          setValues({ ...values, result: event.target.value as Result })
        }
        error={errors.result}
      >
        <option value="">Choose one</option>
        {options(RESULT_TEXT)}
      </Select>
      <FormError>{errors.form}</FormError>
      <div>
        <Button type="submit" wide pending={pending && "Saving"}>
          Save
        </Button>
      </div>
    </form>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useRun } from "@/app/use-run";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextArea } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { AnswerSaver, type SaveStatus } from "@/lib/answer-saver";
import { draftKey } from "@/lib/tab-drafts";
import type { OwnAnswers, OwnQuestion } from "@/modules/quizzes/student";
import { count } from "../../batches/text";
import { saveAnswerAction, submitQuizAction } from "../actions";

const STATUS: Record<SaveStatus, string> = {
  saved: "Every answer is saved",
  saving: "Saving",
  offline:
    "No connection. Go on: your answers are sent when it is back. The clock does not stop.",
  late: "The time is over. What was saved counts.",
  refused: "The last answer could not be saved. Open the page again.",
};
/** What was typed last must still arrive before the server stops accepting. */
const FLUSH_BEFORE_MS = 1500;
/** Said to a screen reader now and then, not every second. */
const SPOKEN = [60, 30, 10];

const clockText = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

const tabStore = () => {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
};

export function TakeQuiz({
  owner,
  title,
  attemptId,
  leftMs,
  questions,
  answers: saved,
}: {
  owner: string;
  title: string;
  attemptId: string;
  leftMs: number;
  questions: OwnQuestion[];
  answers: OwnAnswers;
}) {
  const router = useRouter();
  const [answers, setAnswers] = useState<OwnAnswers>(saved);
  const [seconds, setSeconds] = useState(Math.ceil(leftMs / 1000));
  const [asking, setAsking] = useState(false);
  const { errors, pending, run } = useRun();
  const [saver, setSaver] = useState<AnswerSaver | null>(null);
  const status = useSyncExternalStore(
    saver?.subscribe ?? (() => () => {}),
    saver?.getStatus ?? (() => "saved" as const),
    () => "saved" as const,
  );

  useEffect(() => {
    const own = new AnswerSaver(
      draftKey(owner, "quiz", attemptId),
      tabStore(),
      (id, answer) => saveAnswerAction(attemptId, id, answer),
    );
    const start = () => {
      setSaver(own);
      // Typed before a reload, and not sent yet.
      if (own.unsent().size > 0) {
        setAnswers((old) => ({ ...old, ...Object.fromEntries(own.unsent()) }));
        void own.flush();
      }
    };
    start();
    const back = () => void own.flush();
    window.addEventListener("online", back);
    return () => {
      own.stop();
      window.removeEventListener("online", back);
    };
  }, [owner, attemptId]);

  // The server decides when the time is over. This clock only shows it, and does not follow the device's own time.
  useEffect(() => {
    const end = performance.now() + leftMs;
    let flushed = false;
    const tick = setInterval(() => {
      const left = end - performance.now();
      setSeconds(Math.max(0, Math.ceil(left / 1000)));
      if (left <= FLUSH_BEFORE_MS && !flushed) {
        flushed = true;
        void saver?.flush();
      }
      if (left <= 0) {
        clearInterval(tick);
        router.refresh();
      }
    }, 250);
    return () => clearInterval(tick);
  }, [leftMs, saver, router]);

  const over = seconds === 0 || status === "late";
  const set = (id: string, answer: string | number, soon = false) => {
    setAnswers((old) => ({ ...old, [id]: answer }));
    saver?.change(id, answer, soon);
  };
  const isAnswered = ({ id }: OwnQuestion) =>
    String(answers[id] ?? "").trim() !== "";
  const missing = questions.filter((question) => !isAnswered(question)).length;
  const spoken = SPOKEN.find((at) => seconds <= at && seconds > at - 5);
  const handIn = () =>
    run("", async () => {
      if (!(await saver?.flush()))
        return {
          form: "Not every answer has arrived yet. Check the connection and press again.",
        };
      return submitQuizAction(attemptId);
    });
  return (
    <>
      <PageHeader
        title={title}
        before={`${questions.length - missing} of ${questions.length} answered`}
      />
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-x-16 border-b border-line bg-surface px-16 py-8 tablet:px-24">
        <p>
          <span className="sr-only">Time left: </span>
          <strong className="text-20 tabular-nums">
            {over ? "The time is over" : clockText(seconds)}
          </strong>
        </p>
        <p role="status">{STATUS[status]}</p>
        <p aria-live="assertive" className="sr-only">
          {spoken ? `${spoken} seconds left` : ""}
        </p>
      </div>
      <PageBody>
        <ol className="flex max-w-[40rem] flex-col gap-40">
          {questions.map((question, i) => (
            <li key={question.id} className="[overflow-wrap:anywhere]">
              {question.choices ? (
                <fieldset disabled={over} className="flex flex-col gap-4">
                  <legend className="pb-8 font-semibold whitespace-pre-wrap">
                    {i + 1}. {question.prompt}
                  </legend>
                  {question.choices.map((choice, at) => (
                    <label
                      key={at}
                      className="flex min-h-tap cursor-pointer items-center gap-12 rounded-control drawn-line border-control-line bg-surface px-12 py-8 has-checked:border-brand has-checked:bg-brand-soft"
                    >
                      <input
                        type="radio"
                        name={question.id}
                        checked={answers[question.id] === at}
                        onChange={() => set(question.id, at)}
                        className="size-24 flex-none accent-brand"
                      />
                      {choice}
                    </label>
                  ))}
                </fieldset>
              ) : (
                <TextArea
                  label={`${i + 1}. ${question.prompt}`}
                  rows={3}
                  maxLength={2000}
                  disabled={over}
                  value={String(answers[question.id] ?? "")}
                  onChange={(event) =>
                    set(question.id, event.target.value, true)
                  }
                  onBlur={() => void saver?.flush()}
                />
              )}
            </li>
          ))}
        </ol>
        <FormError>{errors.form}</FormError>
        <div>
          <Button
            wide
            size="large"
            unavailable={over}
            pending={pending && "Handing in"}
            onClick={() => (missing > 0 ? setAsking(true) : handIn())}
          >
            Hand in
          </Button>
        </div>
        <Dialog
          open={asking}
          onClose={() => setAsking(false)}
          title="Hand in now?"
          closeLabel="Go on writing"
          actions={
            <Button
              onClick={() => {
                setAsking(false);
                handIn();
              }}
            >
              Hand in anyway
            </Button>
          }
        >
          {count(missing, "question")} without an answer. After handing in you
          cannot change anything.
        </Dialog>
      </PageBody>
    </>
  );
}

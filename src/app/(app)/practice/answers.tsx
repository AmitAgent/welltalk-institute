import type { PracticeAttempt } from "@/modules/practice";
import { practiceOutcomeText } from "./text";

/** What was handed in, next to what the teacher wrote. For the student and their teachers alike. */
export const PracticeAnswers = ({ attempt }: { attempt: PracticeAttempt }) => (
  <ol className="flex max-w-[40rem] flex-col gap-24">
    {attempt.answers.map((one, i) => (
      <li
        key={one.id}
        className="flex flex-col gap-8 border-t border-line pt-16 [overflow-wrap:anywhere]"
      >
        <p className="font-semibold whitespace-pre-wrap">
          {i + 1}. {one.prompt || "Build a sentence"}
        </p>
        <p className="whitespace-pre-wrap">
          {one.answer.trim() || "No answer"}
        </p>
        {one.outcome !== "none" && (
          <p>
            <strong>{practiceOutcomeText(attempt.kind, one.outcome)}</strong>
          </p>
        )}
        {one.accepted.length > 0 &&
          (one.outcome !== "right" || one.accepted.length > 1) && (
            <p>
              {one.accepted.length > 1 ? "Checked answers: " : "Right answer: "}
              {one.accepted.join(" / ")}
            </p>
          )}
        {one.example && (
          <p className="whitespace-pre-wrap">
            Example by your teacher: {one.example}
          </p>
        )}
        {one.explanation && <p className="text-ink-muted">{one.explanation}</p>}
      </li>
    ))}
  </ol>
);

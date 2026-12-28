import type { ReactNode } from "react";
import { Section } from "@/components/shell/app-shell";
import { TextLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { dayText } from "@/lib/dates";
import type { Comparison, ShownStep, TimelineEntry } from "@/modules/growth";
import { PRACTICE_KIND_TEXT, practiceCountText } from "../practice/text";
import { countsText } from "../quizzes/text";
import { aboutText } from "../student/feedback-text";

export function stepText({ text, subject, reason }: ShownStep) {
  if (text) return text;
  if (reason.from === "assigned") return `Do the practice "${subject}"`;
  if (reason.from === "quiz") return `Go over "${subject}" again`;
  return `Try "${subject}" once more`;
}
export function reasonText({ reason }: ShownStep) {
  switch (reason.from) {
    case "assigned":
      return `Given by ${reason.by}${reason.dueOn ? `, until ${dayText(reason.dueOn)}` : ""}.${reason.note ? ` ${reason.note}` : ""}`;
    case "feedback":
      return `From ${reason.by}'s feedback${reason.group ? ` for ${reason.group}` : ""} after "${reason.title}", ${dayText(reason.day)}.`;
    case "quiz":
      return `${reason.right} of ${reason.asked} answers about it were right in the quiz "${reason.title}", ${dayText(reason.day)}.`;
    case "practice":
      return `${reason.right} of ${reason.checked} were right on ${dayText(reason.day)}.`;
  }
}

export function Steps({
  steps,
  controls,
}: {
  steps: ShownStep[];
  /** For a student: opens the practice. For a teacher: changes the step. */
  controls: (step: ShownStep) => ReactNode;
}) {
  return (
    <Section title="What to do next">
      {steps.length === 0 ? (
        <p>
          Nothing to suggest now. Suggestions come from feedback, quizzes and
          practice of the last 60 days.
        </p>
      ) : (
        <ol className="flex max-w-[40rem] flex-col divide-y divide-line border-y border-line">
          {steps.map((step) => (
            <li
              key={step.key}
              className="flex flex-col gap-8 py-16 [overflow-wrap:anywhere]"
            >
              <p className="font-semibold">{stepText(step)}</p>
              <p className="text-ink-muted">
                Why: {reasonText(step)}
                {step.changedBy && ` Changed by ${step.changedBy}.`}
              </p>
              {controls(step)}
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

const COMPARED = {
  mark: "Teacher's marks",
  quiz: "Quiz answers",
  practice: "Practice",
};
const CHANGE = {
  more: "More than the first time.",
  same: "The same as the first time.",
  fewer: "Fewer than the first time.",
};
const pointText = ({ source, first, last }: Comparison) => {
  const one = (point: Comparison["first"]) =>
    `${point.right} ${source === "mark" ? "out of" : "of"} ${point.of}${source === "mark" ? "" : " right"} on ${dayText(point.day)}`;
  return `${one(first)}, then ${one(last)}.`;
};

export const Comparisons = ({ comparisons }: { comparisons: Comparison[] }) => (
  <Section title="Similar tasks side by side">
    {comparisons.length === 0 ? (
      <p>
        Not enough evidence yet. The same kind of task is needed on two
        different days.
      </p>
    ) : (
      <ul className="max-w-[40rem] divide-y divide-line border-y border-line">
        {comparisons.map((one, i) => (
          <li key={i} className="py-12 [overflow-wrap:anywhere]">
            <p className="text-14 text-ink-muted">{COMPARED[one.source]}</p>
            <p className="font-semibold">{one.name}</p>
            <p>
              {pointText(one)} {one.change && CHANGE[one.change]}
            </p>
            {one.source === "practice" && (
              <p className="text-14 text-ink-muted">
                It was the same practice, so its answers were known.
              </p>
            )}
          </li>
        ))}
      </ul>
    )}
  </Section>
);

const SOURCE = {
  feedback: "Feedback from your teacher",
  mark: "Teacher's mark",
  quiz: "Quiz result",
  practice: "Practice",
  ai: "AI practice feedback, not from a teacher",
};
/** Solid indigo for a teacher, dashed for AI, plain for the rest, always with the words. */
const LOOK = {
  feedback: "border-l-4 border-indigo",
  mark: "border-l-4 border-indigo",
  quiz: "border-l-4 border-line",
  practice: "border-l-4 border-line",
  ai: "border-l-4 border-dashed border-ink-muted",
};

function Entry({ entry }: { entry: TimelineEntry }) {
  switch (entry.source) {
    case "feedback": {
      const { feedback } = entry;
      return (
        <>
          <p className="font-semibold">
            {feedback.type}: {feedback.title}
          </p>
          <p>
            {aboutText(feedback)}. Approved by {feedback.approvedBy}.
          </p>
          {feedback.didWell && <p>Did well: {feedback.didWell}</p>}
          {feedback.workOn && <p>Work on: {feedback.workOn}</p>}
          {feedback.nextStep && <p>Next step: {feedback.nextStep}</p>}
        </>
      );
    }
    case "mark": {
      const { mark, group, title } = entry.feedback;
      return (
        <>
          <p className="font-semibold">{title}</p>
          <p>
            {mark!.given} out of {mark!.outOf}
            {group && `, for the whole group, ${group}`}
          </p>
        </>
      );
    }
    case "quiz":
      return (
        <>
          <p className="font-semibold">{entry.title}</p>
          <p>{countsText(entry.counts)}</p>
        </>
      );
    case "practice":
      return (
        <>
          <p className="font-semibold">{entry.attempt.title}</p>
          <p>
            {PRACTICE_KIND_TEXT[entry.attempt.kind]}.{" "}
            {practiceCountText(entry.attempt.counts)}.
          </p>
        </>
      );
    case "ai":
      return (
        <>
          <p className="font-semibold">{entry.attempt.title}</p>
          <ul className="list-disc pl-24">
            {entry.feedback.points.map((point, i) => (
              <li key={i}>
                <q>{point.quote}</q>: {point.text}
              </li>
            ))}
          </ul>
        </>
      );
  }
}

/** The newest first. More on request, so the page stays quick on a phone. */
export const SHOWN = 20;

export function Timeline({
  timeline,
  all,
  allHref,
}: {
  timeline: TimelineEntry[];
  all: boolean;
  allHref: "?all=1";
}) {
  const shown = all ? timeline : timeline.slice(0, SHOWN);
  return (
    <Section title="Everything so far">
      {timeline.length === 0 && (
        <EmptyState title="Nothing yet">
          Feedback, quizzes and practice appear here, each with its date.
        </EmptyState>
      )}
      <ol className="flex max-w-[40rem] flex-col gap-24">
        {shown.map((entry, i) => (
          <li
            key={i}
            className={`flex flex-col gap-4 pl-16 [overflow-wrap:anywhere] ${LOOK[entry.source]}`}
          >
            <p className="text-14 text-ink-muted">
              {SOURCE[entry.source]}, {dayText(entry.day)}
            </p>
            <Entry entry={entry} />
          </li>
        ))}
      </ol>
      {shown.length < timeline.length && (
        <p>
          <TextLink href={allHref}>Show all {timeline.length} entries</TextLink>
        </p>
      )}
    </Section>
  );
}

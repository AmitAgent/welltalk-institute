import type { ReactNode } from "react";

/**
 * Who wrote it decides the outline and the label together, so neither can be left out or mixed up.
 * Solid indigo: approved by a teacher. Dashed grey: AI, always said in words.
 */
export type FeedbackSource =
  | { kind: "teacher"; approvedBy: string; aiHelped?: boolean }
  | { kind: "ai-draft" }
  | { kind: "ai-practice" };

const AI_LABELS = {
  "ai-draft": { title: "AI draft", note: "Student cannot see this yet" },
  "ai-practice": {
    title: "AI practice feedback",
    note: "Written by AI, not by your teacher",
  },
};

export function FeedbackPanel({
  source,
  title,
  date,
  about,
  mark,
  correctedOn,
  didWell,
  workOn,
  nextStep,
  children,
  actions,
}: {
  source: FeedbackSource;
  /** What the feedback is about, such as the activity. */
  title: string;
  date?: string;
  /** Under the title, such as who it is for. */
  about?: string;
  /** Only when the teacher lets students see it. */
  mark?: string;
  didWell?: string;
  workOn?: string;
  nextStep?: string;
  /** Set when a newer version replaced one the student may have read. */
  correctedOn?: string;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  const parts = [
    ["Did well", didWell],
    ["Work on", workOn],
    ["Next step", nextStep],
    ["Teacher's mark", mark],
  ].filter(([, text]) => text);
  const ai = source.kind === "teacher" ? null : AI_LABELS[source.kind];
  return (
    <article
      className={`flex flex-col gap-12 rounded-panel drawn-line bg-surface p-16 ${ai ? "border-dashed border-ink-muted" : "border-indigo"}`}
    >
      {ai && (
        <p className="flex flex-wrap justify-between gap-x-12">
          <strong>{ai.title}</strong>
          <span className="text-ink-muted">{ai.note}</span>
        </p>
      )}
      <div className="flex flex-wrap justify-between gap-x-12">
        <h3 className="font-text text-16">{title}</h3>
        {date && <span className="flex-none text-ink-muted">{date}</span>}
      </div>
      {about && <p className="font-semibold">{about}</p>}
      {parts.length > 0 && (
        <dl className="flex flex-col gap-12">
          {parts.map(([label, text]) => (
            <div key={label}>
              <dt className="text-14 text-ink-muted">{label}</dt>
              <dd className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                {text}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {children}
      {source.kind === "teacher" && (
        <p className="text-14 font-semibold text-indigo">
          Approved by {source.approvedBy}.
          {source.aiHelped && " Wording helped by AI."}
          {correctedOn && ` Corrected on ${correctedOn}.`}
        </p>
      )}
      {actions && <div className="flex flex-wrap gap-12">{actions}</div>}
    </article>
  );
}

/** The teacher's own words, exactly as written. */
export const OriginalNote = ({ children }: { children: string }) => (
  <q className="bg-brand-soft box-decoration-clone px-4 py-4 [quotes:none]">
    {children}
  </q>
);

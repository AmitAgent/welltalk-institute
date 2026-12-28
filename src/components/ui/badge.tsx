import type { ReactNode } from "react";

const TONES = {
  neutral: "border-control-line text-ink",
  /** Approved or shared by a teacher. */
  approved: "border-indigo text-indigo",
  /** Not final yet, or written by AI. */
  draft: "border-dashed border-ink-muted text-ink-muted",
};

/** The words carry the state; the outline only repeats it. */
export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: keyof typeof TONES;
  children: ReactNode;
}) {
  return (
    <span
      className={`inline-block rounded-control drawn-line bg-surface px-8 text-14 font-medium whitespace-nowrap ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

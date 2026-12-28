import type { PracticeKind, PracticeOutcome } from "@/modules/practice/rules";

export const PRACTICE_KIND_TEXT: Record<PracticeKind, string> = {
  sentence: "Build a sentence",
  grammar: "Grammar",
  vocabulary: "Vocabulary in context",
  speaking: "Speaking prompt, answered in writing",
};
/** A typed answer that nobody has checked may still be good English, so it is not called wrong. */
export const practiceOutcomeText = (
  kind: PracticeKind,
  outcome: PracticeOutcome,
) =>
  ({
    right: "Right",
    different:
      kind === "grammar" ? "Not one of the checked answers" : "Not right",
    read: "Compare it with the example",
    none: "No answer",
  })[outcome];
export const practiceCountText = (
  counts: { right: number; checked: number } | null,
) => (counts ? `${counts.right} of ${counts.checked} right` : "Written");

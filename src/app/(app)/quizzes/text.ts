import type {
  Difficulty,
  QuestionKind,
  Result,
} from "@/modules/quizzes/results";
import type { QuizState } from "@/modules/quizzes";
import type { Outcome, Tally } from "@/modules/quizzes/results";

export const KIND_TEXT: Record<QuestionKind, string> = {
  mcq: "Choose one of several",
  true_false: "True or false",
  vocabulary: "Vocabulary in context, choose the word",
  short_answer: "Short answer",
  correction: "Correct the sentence",
  scenario: "What would you say in this situation",
};
export const DIFFICULTY_TEXT: Record<Difficulty, string> = {
  easy: "Easy",
  medium: "Medium",
  hard: "Hard",
};
export const RESULT_TEXT: Record<Result, string> = {
  right: "Right",
  partly: "Partly right",
  wrong: "Not right",
};
export const OUTCOME_TEXT: Record<Outcome, string> = {
  ...RESULT_TEXT,
  none: "No answer",
  waiting: "Not marked yet",
};
export const STATE_TEXT: Record<QuizState, string> = {
  draft: "Draft",
  upcoming: "Not open yet",
  open: "Open now",
  closed: "Closed",
};

/** "3 of 5 right, 1 partly right, 1 not marked yet". Counts only, never a percentage. */
export function countsText(counts: Tally) {
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  return [
    `${counts.right} of ${total} right`,
    counts.partly && `${counts.partly} partly right`,
    counts.waiting && `${counts.waiting} not marked yet`,
    counts.none && `${counts.none} without an answer`,
  ]
    .filter(Boolean)
    .join(", ");
}
export const answerText = (
  question: { choices: string[] | null },
  answer: { choice: number | null; text: string | null } | null,
) =>
  (question.choices
    ? question.choices[answer?.choice ?? -1]
    : answer?.text?.trim()) || null;

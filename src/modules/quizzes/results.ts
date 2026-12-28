import {
  CHOICE_KINDS,
  type AnswerKey,
  type QuestionKind,
  type QuizPart,
  type QuizQuestion,
  type Result,
} from "@/db/schema";

/** Pure rules, without the database, so each one can be read and tested by itself. */

export const isChoice = (kind: QuestionKind) =>
  (CHOICE_KINDS as readonly string[]).includes(kind);

export type Answer = { choice: number | null; text: string | null };
/** "none": no answer was given. "waiting": a teacher has not looked at it yet. */
export type Outcome = Result | "none" | "waiting";

export function outcomeOf(
  question: Pick<QuizQuestion, "kind">,
  key: AnswerKey,
  answer: Answer | undefined,
  /** The teacher's newest decision about an open answer. */
  mark: Result | undefined,
): Outcome {
  if (isChoice(question.kind)) {
    if (!answer || answer.choice === null) return "none";
    return answer.choice === key.correct ? "right" : "wrong";
  }
  if (!answer?.text?.trim()) return "none";
  return mark ?? "waiting";
}

export type Tally = Record<Outcome, number>;
export function tally(outcomes: Outcome[]): Tally {
  const counts = { right: 0, partly: 0, wrong: 0, none: 0, waiting: 0 };
  for (const outcome of outcomes) counts[outcome]++;
  return counts;
}

export type TopicResult = Tally & {
  topic: string;
  /** How often it was asked and has an outcome. */
  asked: number;
  explainAgain: boolean;
};
/** Fewer than this many right out of 10 means: explain it again. A plain rule, not a judgement of anyone. */
export const RIGHT_OF_TEN = 7;

/** The weakest topic first. */
export function byTopic(
  answers: { topic: string; outcome: Outcome }[],
): TopicResult[] {
  const topics = new Map<string, Outcome[]>();
  for (const { topic, outcome } of answers)
    topics.set(topic, [...(topics.get(topic) ?? []), outcome]);
  return [...topics]
    .map(([topic, outcomes]) => {
      const counts = tally(outcomes);
      const asked = outcomes.length - counts.waiting;
      return {
        topic,
        ...counts,
        asked,
        explainAgain: asked > 0 && counts.right * 10 < asked * RIGHT_OF_TEN,
      };
    })
    .sort(
      (a, b) =>
        a.right / (a.asked || 1) - b.right / (b.asked || 1) ||
        a.topic.localeCompare(b.topic),
    );
}

export type BankQuestion = QuizQuestion & {
  key: AnswerKey;
  /** In how many quizzes it was used. */
  uses: number;
};
export const sameTopic = (a: string, b: string) =>
  a.trim().toLowerCase() === b.trim().toLowerCase();
export const fits = (
  question: Pick<QuizQuestion, "topic" | "difficulty" | "kind">,
  part: Omit<QuizPart, "count">,
) =>
  sameTopic(question.topic, part.topic) &&
  question.difficulty === part.difficulty &&
  !isChoice(question.kind) === part.open;

function shuffled<T>(items: T[], random: () => number): T[] {
  const all = [...items];
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [all[i], all[j]] = [all[j]!, all[i]!];
  }
  return all;
}

/**
 * Every set gets the same number of questions of each topic, difficulty and way of answering, and no question is in two
 * sets. Questions used least so far come first. Returns the part that the bank is too small for.
 */
export function pickSets(
  bank: BankQuestion[],
  parts: QuizPart[],
  sets: number,
  random = Math.random,
): { sets: BankQuestion[][] } | { missing: QuizPart; have: number } {
  const picked: BankQuestion[][] = Array.from({ length: sets }, () => []);
  for (const part of parts) {
    const found = shuffled(
      bank.filter((question) => fits(question, part)),
      random,
    ).sort((a, b) => a.uses - b.uses);
    if (found.length < part.count * sets)
      return { missing: part, have: found.length };
    found
      .slice(0, part.count * sets)
      .forEach((question, i) => picked[i % sets]!.push(question));
  }
  return { sets: picked.map((set) => shuffled(set, random)) };
}

export type { Difficulty, QuestionKind, Result } from "@/db/schema";

import type { PracticeItem, PracticeKind } from "@/db/schema";

/** Pure rules, without the database, so each one can be read and tested by itself. */

/** Spaces, capitals, the kind of quotes and the full stop at the end do not count. Everything else does. */
const plain = (text: string) =>
  text
    .normalize("NFC")
    .replace(/[‘’`]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[\s.!?।]+$/u, "")
    .toLowerCase();

/**
 * "right": one of the answers the teacher has checked. "different": not one of them, which for a typed sentence does not
 * prove it wrong. "read": a speaking prompt, which nobody has checked. "none": no answer.
 */
export type PracticeOutcome = "right" | "different" | "read" | "none";

export function checkAnswer(
  kind: PracticeKind,
  item: Pick<PracticeItem, "accepted">,
  answer: string | undefined,
): PracticeOutcome {
  if (!answer?.trim()) return "none";
  if (kind === "speaking") return "read";
  return item.accepted.some((one) => plain(one) === plain(answer))
    ? "right"
    : "different";
}

export type PracticeCounts = { right: number; checked: number };
/** Null for speaking prompts: there is nothing to count. */
export function countRight(
  kind: PracticeKind,
  items: PracticeItem[],
  answers: Record<string, string>,
): PracticeCounts | null {
  if (kind === "speaking") return null;
  return {
    right: items.filter(
      (item) => checkAnswer(kind, item, answers[item.id]) === "right",
    ).length,
    checked: items.length,
  };
}

export const wordsOf = (sentence: string) =>
  sentence
    .trim()
    .replace(/[\s.!?।]+$/u, "")
    .split(/\s+/)
    .filter(Boolean);

/** Always the same order for the same item, and never the right one when there is another. */
export function mixedWords({ id, accepted }: PracticeItem): string[] {
  const words = wordsOf(accepted[0] ?? "");
  let seed = [...id].reduce(
    (sum, letter) => (sum * 31 + letter.charCodeAt(0)) >>> 0,
    7,
  );
  const mixed = [...words];
  for (let i = mixed.length - 1; i > 0; i--) {
    seed = (seed * 1_103_515_245 + 12_345) >>> 0;
    const j = Math.floor((seed / 2 ** 32) * (i + 1));
    [mixed[i], mixed[j]] = [mixed[j]!, mixed[i]!];
  }
  const right = accepted.some((one) => plain(one) === plain(mixed.join(" ")));
  return right ? [...mixed.slice(1), mixed[0]!] : mixed;
}

/** What the student is given. The checked answers come after handing in. */
export type OpenItem = {
  id: string;
  prompt: string;
  choices: string[] | null;
  /** Only for building a sentence. */
  words: string[] | null;
};
export const withoutAnswers = (
  kind: PracticeKind,
  item: PracticeItem,
): OpenItem => ({
  id: item.id,
  prompt: item.prompt,
  choices: item.choices,
  words: kind === "sentence" ? mixedWords(item) : null,
});

export type { PracticeAiPoint, PracticeItem, PracticeKind } from "@/db/schema";

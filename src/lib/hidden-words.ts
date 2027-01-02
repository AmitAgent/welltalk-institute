/**
 * What the teacher sees before a note goes to the AI, and how words they tap are hidden. The page and the server use
 * the same function, so the text on the screen is letter for letter the text that is sent.
 */
export const PLACEHOLDER = /\[(?:Student|Teacher|Place|Detail|Hidden) \d+\]/gi;

const WORD = String.raw`[\p{L}\p{M}\p{N}]+`;
const PLACEHOLDER_OR_WORD = () =>
  new RegExp(`${PLACEHOLDER.source}|${WORD}`, "giu");
const isPlaceholder = (text: string) => text.startsWith("[");

/** The words in a piece of text, without the placeholders. */
export const wordsIn = (text: string) =>
  (text.match(PLACEHOLDER_OR_WORD()) ?? []).filter((w) => !isPlaceholder(w));

/** Pieces between spaces, line by line. A placeholder is never cut in two. */
export const piecesOf = (text: string): string[][] =>
  text
    .split(/\r?\n/)
    .map(
      (line) =>
        line.match(new RegExp(`(?:${PLACEHOLDER.source}|\\S)+`, "gi")) ?? [],
    );

/** Hides each of these words everywhere in the text. */
export function hideWords(text: string, words: readonly string[]) {
  const hidden = new Set(words.map((word) => word.toLowerCase()));
  const given = new Map<string, string>();
  const originals = new Map<string, string>();
  const shown = text.replace(PLACEHOLDER_OR_WORD(), (found) => {
    if (isPlaceholder(found) || !hidden.has(found.toLowerCase())) return found;
    const known = given.get(found);
    if (known) return known;
    const placeholder = `[Hidden ${given.size + 1}]`;
    given.set(found, placeholder);
    originals.set(placeholder.toLowerCase(), found);
    return placeholder;
  });
  return { text: shown, originals };
}

/** What every answer of a model is checked with. An answer is never trusted. */

const plain = (words: string) =>
  words
    .normalize("NFC")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .toLowerCase()
    .trim();
const isLetter = (character: string | undefined) =>
  !!character && /[\p{L}\p{M}\p{N}]/u.test(character);

/** Whole words only: "art" is not in "start". */
export function isQuoteOf(quote: string, source: string) {
  const [part, whole] = [plain(quote), plain(source)];
  if (!/\p{L}/u.test(part)) return false;
  for (let at = whole.indexOf(part); at >= 0; at = whole.indexOf(part, at + 1))
    if (
      !(isLetter(whole[at - 1]) && isLetter(part[0])) &&
      !(isLetter(whole[at + part.length]) && isLetter(part.at(-1)))
    )
      return true;
  return false;
}

export const LINK = /https?:|www\.|\b[a-z0-9-]+\.(?:com|in|org|net|io)\b/i;

/** Null when it is not JSON at all. Some models put it between code marks. */
export function jsonIn(answer: string): unknown {
  try {
    return JSON.parse(answer.replace(/^\s*```(?:json)?|```\s*$/g, ""));
  } catch {
    return null;
  }
}

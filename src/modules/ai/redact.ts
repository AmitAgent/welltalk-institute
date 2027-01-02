import { hideWords, PLACEHOLDER, wordsIn } from "@/lib/hidden-words";
import { likeNames } from "./names";

/**
 * Takes out what must not leave WellTalk and puts it back afterwards. A placeholder such as "[Student 1]" stands for
 * exactly the letters that were there.
 */
export type Private = {
  students: string[];
  teachers: string[];
  /** Batch, course and group names. */
  places: string[];
};
export type Redacted = {
  text: string;
  restore: (text: string) => string;
  /** False when the text holds a placeholder that was never given out. */
  knows: (text: string) => boolean;
};

const LETTER = String.raw`[\p{L}\p{M}\p{N}]`;
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const spaced = (text: string) =>
  escape(text.trim()).replace(/\s+/g, String.raw`\s+`);

/** The full name, and each word of it, because teachers write first names. Single letters would match too much. */
const namesOf = (people: string[]) =>
  people.flatMap((name) => [
    name,
    ...name.split(/[\s.]+/).filter((word) => [...word].length > 1),
  ]);
const anyOf = (words: string[]) => {
  const list = [...new Set(words.map(spaced))].filter(Boolean);
  if (list.length === 0) return null;
  // The longest first, so a full name is one person.
  list.sort((a, b) => b.length - a.length);
  return `(?<!${LETTER})(?:${list.join("|")})(?!${LETTER})`;
};

const DETAILS = [
  // Something that already looks like a placeholder must not be mistaken for one of ours.
  PLACEHOLDER.source,
  String.raw`[^\s@]+@[^\s@]+\.[^\s@]+`,
  String.raw`(?:https?:\/\/|www\.)\S+`,
  // Phone numbers and other long numbers, however they are spaced.
  String.raw`\+?\p{Nd}(?:[\s().-]*\p{Nd}){5,}`,
  // Ages: "15 years old", "15 yrs", "age 15", "15 saal", "15 साल".
  String.raw`\p{Nd}{1,2}[\s-]*(?:years?|yrs?|y\/o|saal|sal|साल|वर्ष)(?:[\s-]*old)?(?!${LETTER})`,
  String.raw`(?<!${LETTER})(?:aged?|umar|umr|उम्र)\s*(?:is|:)?\s*\p{Nd}{1,2}(?!${LETTER})`,
].join("|");

/** `hidden` holds more words the teacher wants to keep back. */
export function redact(
  text: string,
  secret: Private,
  hidden: readonly string[] = [],
): Redacted {
  text = text.normalize("NFC");
  const written = [...new Set(wordsIn(text))];
  const people = (names: string[]) => {
    const all = namesOf(names);
    return anyOf([...all, ...likeNames(written, all)]);
  };
  const originals = new Map<string, string>();
  const given = new Map<string, string>();
  const kinds = [
    ["Detail", DETAILS],
    ["Place", anyOf(secret.places)],
    ["Student", people(secret.students)],
    ["Teacher", people(secret.teachers)],
  ] as const;
  const used = kinds.filter(([, pattern]) => pattern);
  // One pass, so a replacement is never searched again.
  const all = new RegExp(
    used.map(([kind, pattern]) => `(?<${kind}>${pattern})`).join("|"),
    "giu",
  );
  const counts = new Map<string, number>();
  const redacted = text.replace(all, (match, ...rest) => {
    const groups = rest.at(-1) as Record<string, string | undefined>;
    const kind = used.find(([name]) => groups[name] !== undefined)![0];
    const known = given.get(`${kind}:${match}`);
    if (known) return known;
    const number = (counts.get(kind) ?? 0) + 1;
    counts.set(kind, number);
    const placeholder = `[${kind} ${number}]`;
    given.set(`${kind}:${match}`, placeholder);
    originals.set(placeholder.toLowerCase(), match);
    return placeholder;
  });
  const asked = hideWords(redacted, hidden);
  for (const [placeholder, word] of asked.originals)
    originals.set(placeholder, word);
  return {
    text: asked.text,
    restore: (answer) =>
      answer.replace(
        PLACEHOLDER,
        (found) => originals.get(found.toLowerCase()) ?? found,
      ),
    knows: (answer) =>
      (answer.match(PLACEHOLDER) ?? []).every((found) =>
        originals.has(found.toLowerCase()),
      ),
  };
}

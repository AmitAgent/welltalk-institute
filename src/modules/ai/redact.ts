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

const PLACEHOLDER = /\[(?:Student|Teacher|Place|Detail) \d+\]/gi;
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

export function redact(text: string, secret: Private): Redacted {
  const originals = new Map<string, string>();
  const given = new Map<string, string>();
  const kinds = [
    ["Detail", DETAILS],
    ["Place", anyOf(secret.places)],
    ["Student", anyOf(namesOf(secret.students))],
    ["Teacher", anyOf(namesOf(secret.teachers))],
  ] as const;
  const used = kinds.filter(([, pattern]) => pattern);
  // One pass, so a replacement is never searched again.
  const all = new RegExp(
    used.map(([kind, pattern]) => `(?<${kind}>${pattern})`).join("|"),
    "giu",
  );
  const counts = new Map<string, number>();
  const redacted = text.normalize("NFC").replace(all, (match, ...rest) => {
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
  return {
    text: redacted,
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

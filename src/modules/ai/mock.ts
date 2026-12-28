import type { TextProvider } from "./provider";

const WEAK =
  /mistake|weak|improv|low|slow|fast|unclear|nervous|bad|poor|need|more|less|kam|galat|nahi|not|no\b|too|मिस्टेक|कम/iu;

function feedback(note: string) {
  const parts = note
    .split(/[,.;\n]+/)
    .map((part) => part.trim())
    .filter((part) => /\p{L}/u.test(part))
    .slice(0, 6);
  const point = (quote: string) => ({
    text: `Your teacher noticed: ${quote}.`,
    quote,
  });
  return {
    did_well: [
      ...parts.filter((part) => !WEAK.test(part)).map(point),
      {
        text: "You kept eye contact with everyone.",
        quote: "excellent eye contact with the audience",
      },
    ].slice(-4),
    work_on: parts
      .filter((part) => WEAK.test(part))
      .map(point)
      .slice(0, 4),
    next_step: "Say your main point again in three short sentences.",
  };
}

type MaterialAsked = {
  kind: string;
  pages: { page: number; text: string }[];
};
/** One item for each of the first sentences, each with its real place. */
function material({ kind, pages }: MaterialAsked) {
  const sentences = pages.flatMap(({ page, text }) =>
    (text.match(/[^.!?\n]+[.!?]?/g) ?? [])
      .map((sentence) => sentence.trim())
      .filter((sentence) => (sentence.match(/\p{L}/gu) ?? []).length > 8)
      .slice(0, 3)
      .map((quote) => ({ page, quote })),
  );
  return {
    items: [
      ...sentences.slice(0, 5).map(({ page, quote }) => ({
        text:
          kind === "vocabulary"
            ? (quote.match(/\p{L}{5,}/u)?.[0] ?? quote)
            : `Say it in your own words: ${quote}`,
        more: `From the lesson: ${quote}`,
        page,
        quote,
      })),
      {
        text: "Tell a story about a trip to the moon.",
        more: "",
        page: 1,
        quote: "a trip to the moon",
      },
    ],
  };
}

type PracticeAsked = { answers: { prompt: string; answer: string }[] };
/** One point about the start of each answer, and three that must be removed. */
function practice({ answers }: PracticeAsked) {
  const quote = (text: string) =>
    text.trim().split(/\s+/).slice(0, 4).join(" ");
  return {
    points: [
      ...answers
        .filter(({ answer }) => answer.trim())
        .map(({ answer }) => ({
          about: "structure",
          text: "This beginning is easy to follow.",
          quote: quote(answer),
        })),
      {
        about: "grammar",
        text: "Say this in the past tense.",
        quote: "words that nobody wrote",
      },
      {
        about: "structure",
        text: "You sound confident.",
        quote: quote(answers[0]!.answer),
      },
      {
        about: "vocabulary",
        text: "I give this 8 out of 10.",
        quote: quote(answers[0]!.answer),
      },
    ],
    try_next: "Add one example from your own day.",
  };
}

/**
 * Stands in for a real model in tests and on a developer's machine. It only sorts the parts of what it gets, and it
 * always adds one point that is not there, so that removing such points can be seen working.
 */
export const mockProvider: TextProvider = {
  model: "mock",
  async complete({ system, user }) {
    const asked = JSON.parse(user) as
      { note: string } | MaterialAsked | PracticeAsked;
    const text = JSON.stringify(
      "pages" in asked
        ? material(asked)
        : "answers" in asked
          ? practice(asked)
          : feedback(asked.note),
    );
    return {
      text,
      usage: {
        inputTokens: Math.ceil((system.length + user.length) / 4),
        outputTokens: Math.ceil(text.length / 4),
      },
    };
  },
};

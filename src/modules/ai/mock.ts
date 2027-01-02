import type { TextProvider } from "./provider";

const WEAK =
  /mistake|weak|improv|low|slow|fast|unclear|nervous|bad|poor|need|more|less|kam|galat|nahi|not|no\b|too|मिस्टेक|कम/iu;

/**
 * Stands in for a real model in tests and on a developer's machine. It only sorts the parts of the note, and it always
 * adds one point that is not in the note, so that removing such points can be seen working.
 */
export const mockProvider: TextProvider = {
  model: "mock",
  async complete({ system, user }) {
    const { note } = JSON.parse(user) as { note: string };
    const parts = note
      .split(/[,.;\n]+/)
      .map((part) => part.trim())
      .filter((part) => /\p{L}/u.test(part))
      .slice(0, 6);
    const point = (quote: string) => ({
      text: `Your teacher noticed: ${quote}.`,
      quote,
    });
    const text = JSON.stringify({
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
    });
    return {
      text,
      usage: {
        inputTokens: Math.ceil((system.length + user.length) / 4),
        outputTokens: Math.ceil(text.length / 4),
      },
    };
  },
};

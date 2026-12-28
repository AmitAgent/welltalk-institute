import { expect, it } from "vitest";
import { readPracticeAnswer, type SentAnswer } from "@/modules/ai/practice";
import {
  checkAnswer,
  countRight,
  mixedWords,
  withoutAnswers,
  type PracticeItem,
} from "@/modules/practice/rules";

const item = (over: Partial<PracticeItem> = {}): PracticeItem => ({
  id: "00000000-0000-4000-8000-000000000001",
  prompt: "Correct it.",
  choices: null,
  accepted: ["She doesn't like tea.", "She does not like tea."],
  example: "",
  explanation: "",
  ...over,
});

it("an answer is right when a teacher has checked it, whatever the spaces, capitals and quotes", () => {
  const check = (answer: string) => checkAnswer("grammar", item(), answer);
  expect(check("she doesn’t  like tea")).toBe("right");
  expect(check("She does not like tea!")).toBe("right");
  // Not proved wrong, only not one of the checked ones.
  expect(check("Tea is not for her.")).toBe("different");
  expect(check("She dont like tea")).toBe("different");
  expect(check("  ")).toBe("none");
});

it("a speaking prompt is never counted and never called right", () => {
  const one = item({ accepted: [], example: "I get up at six." });
  expect(checkAnswer("speaking", one, "I wake up early.")).toBe("read");
  expect(countRight("speaking", [one], { [one.id]: "Anything" })).toBeNull();
  expect(countRight("grammar", [item()], {})).toEqual({ right: 0, checked: 1 });
});

it("the words are mixed the same way each time, never in the right order, and none is lost", () => {
  for (let i = 0; i < 40; i++) {
    const one = item({ id: `item-${i}`, accepted: ["Could I sit here?"] });
    const mixed = mixedWords(one);
    expect([...mixed].sort()).toEqual(["Could", "I", "here", "sit"]);
    expect(mixed.join(" ")).not.toBe("Could I sit here");
    expect(mixedWords(one)).toEqual(mixed);
  }
});

it("what a student is given holds no answer", () => {
  const given = withoutAnswers("grammar", item({ explanation: "Use does." }));
  expect(JSON.stringify(given)).not.toMatch(/tea|Use does|accepted|example/);
});

const answers: SentAnswer[] = [
  {
    prompt: "Tell us about your morning.",
    answer: "I get up at six and I goes to school.",
  },
];
const read = (points: unknown[], tryNext: unknown = "Add one example.") =>
  readPracticeAnswer(JSON.stringify({ points, try_next: tryNext }), answers, {
    restore: (text) => text,
  });
const good = {
  about: "grammar",
  text: 'Say "I go to school".',
  quote: "I goes to school",
};

it("keeps only points about words the student wrote", () => {
  expect(read([good])).toEqual({
    points: [good],
    tryNext: "Add one example.",
  });
  for (const bad of [
    { ...good, quote: "I went to the moon" },
    { ...good, quote: "about your morning" },
    { ...good, quote: undefined },
    { ...good, about: "confidence" },
  ])
    expect(read([bad]), JSON.stringify(bad)).toBeNull();
});

it.each([
  "You sound confident.",
  "You seem nervous here.",
  "Your accent is strong.",
  "You are intelligent.",
  "Be less shy.",
  "Your pronunciation is unclear.",
  "This is 8/10.",
  "I give this 80%.",
  "Your score is good.",
  "You are at level B2.",
  "Seven out of ten.",
  "Your teacher will like it.",
  "See www.example.com.",
  "Ask [Student 1].",
])("never shows %j, and puts nothing in its place", (text) => {
  expect(read([{ ...good, text }])).toBeNull();
  expect(read([good], text)?.tryNext).toBe("");
});

it("an answer that cannot be read is nothing, not a default", () => {
  const words = { restore: (text: string) => text };
  for (const text of ["Well done!", "{}", '{"points":[]}', "[]"])
    expect(readPracticeAnswer(text, answers, words)).toBeNull();
});

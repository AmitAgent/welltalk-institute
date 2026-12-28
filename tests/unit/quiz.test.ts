import { expect, it } from "vitest";
import { localTime, momentAt } from "@/lib/dates";
import {
  byTopic,
  outcomeOf,
  pickSets,
  type BankQuestion,
} from "@/modules/quizzes/results";

const KEY = { correct: 1, example: "", explanation: "" };
const question = (id: string, over: Partial<BankQuestion> = {}) =>
  ({
    id,
    kind: "mcq",
    topic: "Requests",
    difficulty: "easy",
    prompt: id,
    choices: ["a", "b"],
    key: KEY,
    uses: 0,
    ...over,
  }) as BankQuestion;

it("marks choices by the key and leaves open answers to the teacher", () => {
  const mcq = { kind: "mcq" as const };
  const open = { kind: "short_answer" as const };
  const none = { ...KEY, correct: null };
  const choice = (n: number | null) => ({ choice: n, text: null });
  const words = (text: string) => ({ choice: null, text });
  expect(outcomeOf(mcq, KEY, choice(1), undefined)).toBe("right");
  expect(outcomeOf(mcq, KEY, choice(0), undefined)).toBe("wrong");
  expect(outcomeOf(mcq, KEY, undefined, undefined)).toBe("none");
  expect(outcomeOf(open, none, words("Hello"), undefined)).toBe("waiting");
  expect(outcomeOf(open, none, words("Hello"), "partly")).toBe("partly");
  expect(outcomeOf(open, none, words("  "), undefined)).toBe("none");
});

it("a topic needs explaining again below 7 of 10 right, and unread answers do not count", () => {
  const all = (topic: string, right: number, wrong: number, waiting = 0) => [
    ...Array.from({ length: right }, () => ({
      topic,
      outcome: "right" as const,
    })),
    ...Array.from({ length: wrong }, () => ({
      topic,
      outcome: "wrong" as const,
    })),
    ...Array.from({ length: waiting }, () => ({
      topic,
      outcome: "waiting" as const,
    })),
  ];
  const topics = byTopic([
    ...all("good", 7, 3),
    ...all("weak", 6, 4),
    ...all("unread", 0, 0, 3),
  ]);
  expect(
    topics.map(({ topic, asked, explainAgain }) => [
      topic,
      asked,
      explainAgain,
    ]),
  ).toEqual([
    ["unread", 0, false],
    ["weak", 10, true],
    ["good", 10, false],
  ]);
});

it("every set has the same topics, difficulty and kinds, and no question twice", () => {
  const bank = [
    ...["1", "2", "3", "4"].map((id) => question(id)),
    question("h1", { difficulty: "hard" }),
    question("h2", { difficulty: "hard" }),
    question("o1", { kind: "short_answer", choices: null }),
    question("o2", { kind: "scenario", choices: null, topic: "requests " }),
    question("other", { topic: "Greetings" }),
  ];
  const parts = [
    { topic: "Requests", difficulty: "easy" as const, open: false, count: 2 },
    { topic: "Requests", difficulty: "hard" as const, open: false, count: 1 },
    { topic: "Requests", difficulty: "easy" as const, open: true, count: 1 },
  ];
  const picked = pickSets(bank, parts, 2);
  if (!("sets" in picked)) throw new Error("not picked");
  const shape = (set: BankQuestion[]) =>
    set.map((q) => `${q.difficulty} ${!q.choices}`).sort();
  expect(shape(picked.sets[0]!)).toEqual(shape(picked.sets[1]!));
  const ids = picked.sets.flat().map((q) => q.id);
  expect(new Set(ids).size).toBe(8);
  expect(ids).not.toContain("other");
  expect(pickSets(bank, parts, 3)).toEqual({ missing: parts[0], have: 4 });
});

it("questions that were used least come first", () => {
  const bank = [
    question("old", { uses: 3 }),
    question("new"),
    question("once", { uses: 1 }),
  ];
  const parts = [
    { topic: "Requests", difficulty: "easy" as const, open: false, count: 2 },
  ];
  for (let i = 0; i < 10; i++) {
    const picked = pickSets(bank, parts, 1);
    expect("sets" in picked && picked.sets[0]!.map((q) => q.id).sort()).toEqual(
      ["new", "once"],
    );
  }
});

it("a time on the wall at the institute is the right moment, and back", () => {
  const india = "Asia/Kolkata";
  const moment = momentAt("2026-12-29T10:30", india)!;
  expect(moment.toISOString()).toBe("2026-12-29T05:00:00.000Z");
  expect(localTime(moment, india)).toBe("2026-12-29T10:30");
  // Clocks change here. 02:30 does not exist on this day.
  expect(momentAt("2026-03-29T02:30", "Europe/Berlin")).toBeNull();
  expect(momentAt("2026-03-29T03:30", "Europe/Berlin")!.toISOString()).toBe(
    "2026-03-29T01:30:00.000Z",
  );
  for (const wrong of ["", "2026-13-01T10:00", "2026-02-30T10:00", "10:30"])
    expect(momentAt(wrong, india), wrong).toBeNull();
});

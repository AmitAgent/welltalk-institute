import { describe, expect, it } from "vitest";
import {
  applyChanges,
  compareSimilar,
  MAX_STEPS,
  suggestSteps,
  type Evidence,
} from "@/modules/growth/rules";
import type { Outcome } from "@/modules/quizzes/results";

const at = (day: string) => new Date(`${day}T10:00:00Z`);
const FROM = "2026-11-01";
const evidence = (over: Partial<Evidence> = {}): Evidence => ({
  feedback: [],
  quizzes: [],
  assigned: [],
  choose: [],
  tries: [],
  ...over,
});
const quiz = (
  day: string,
  outcomes: Outcome[],
  over = {},
): Evidence["quizzes"][number] => ({
  quizId: `quiz-${day}`,
  title: "Start of class",
  day,
  at: at(day),
  answers: outcomes.map((outcome) => ({
    topic: "Polite requests",
    difficulty: "easy",
    outcome,
    ...over,
  })),
});
const task = (id: string, topic = "Polite requests") => ({
  id,
  title: `Task ${id}`,
  topic,
});
const attempt = (
  taskId: string,
  day: string,
  right: number,
  over = {},
): Evidence["tries"][number] => ({
  ...task(taskId),
  id: `${taskId}-${day}`,
  taskId,
  kind: "grammar",
  day,
  at: at(day),
  counts: { right, checked: 5 },
  ...over,
});
const feedback = (day: string, over = {}): Evidence["feedback"][number] => ({
  id: `feedback-${day}`,
  title: "Phones",
  type: "Debate",
  day,
  at: at(day),
  nextStep: "Speak more slowly.",
  approvedBy: "Teacher",
  group: null,
  mark: null,
  ...over,
});
const keys = (input: Partial<Evidence>) =>
  suggestSteps(evidence(input), FROM).map((step) => step.key);

describe("next steps", () => {
  it("without evidence there is nothing to suggest", () => {
    expect(keys({})).toEqual([]);
    expect(keys({ quizzes: [quiz("2026-12-01", ["waiting"])] })).toEqual([]);
  });

  it("what a teacher gave comes first, then the teacher's words, then quizzes, then practice", () => {
    expect(
      keys({
        tries: [attempt("b", "2026-12-02", 1, { topic: "Other" })],
        choose: [task("b", "Other")],
        quizzes: [quiz("2026-12-01", ["wrong"])],
        feedback: [feedback("2026-12-03"), feedback("2026-11-20")],
        assigned: [
          { ...task("a"), by: "T", note: "", dueOn: null, done: false },
          { ...task("c"), by: "T", note: "", dueOn: null, done: true },
        ],
      }),
    ).toEqual([
      "assigned:a",
      "feedback:feedback-2026-12-03",
      "quiz:quiz-2026-12-01:Polite requests",
      "practice:b-2026-12-02",
    ]);
  });

  it("a topic is suggested below 7 of 10 right, with a practice about it when there is one", () => {
    const wrong = [quiz("2026-12-01", ["right", "wrong"])];
    expect(
      suggestSteps(
        evidence({ quizzes: wrong, choose: [task("p", "polite Requests")] }),
        FROM,
      )[0],
    ).toMatchObject({
      taskId: "p",
      reason: { from: "quiz", right: 1, asked: 2 },
    });
    expect(
      keys({ quizzes: [quiz("2026-12-01", ["right", "right", "right"])] }),
    ).toEqual([]);
    // A newer quiz about the same topic went well, or it was practised since, or it was long ago.
    expect(
      keys({ quizzes: [...wrong, quiz("2026-12-05", ["right"])] }),
    ).toEqual([]);
    expect(
      keys({ quizzes: wrong, tries: [attempt("p", "2026-12-02", 5)] }),
    ).toEqual([]);
    expect(keys({ quizzes: [quiz("2026-10-01", ["wrong"])] })).toEqual([]);
  });

  it("a speaking prompt never leads to a suggestion, because nothing was counted", () => {
    expect(
      keys({
        tries: [attempt("s", "2026-12-02", 0, { counts: null })],
        choose: [task("s")],
      }),
    ).toEqual([]);
  });

  it("shows at most three, and a removed one leaves room for the next", () => {
    const steps = suggestSteps(
      evidence({
        quizzes: ["A", "B", "C", "D"].map((topic) => ({
          ...quiz("2026-12-01", ["wrong"], { topic }),
          quizId: topic,
        })),
      }),
      FROM,
    );
    const { shown } = applyChanges(steps, []);
    expect(shown).toHaveLength(MAX_STEPS);
    const after = applyChanges(steps, [
      { key: "quiz:B:B", change: "changed", text: "Read page 2", by: "T" },
      { key: "quiz:A:A", change: "removed", text: null, by: "T" },
      // An older decision about the same step no longer counts.
      { key: "quiz:B:B", change: "removed", text: null, by: "U" },
    ]);
    expect(after.shown.map((step) => step.subject)).toEqual(["B", "C", "D"]);
    expect(after.shown[0]).toMatchObject({
      text: "Read page 2",
      changedBy: "T",
    });
    expect(after.removed.map((step) => step.subject)).toEqual(["A"]);
  });
});

describe("comparing", () => {
  const compare = (input: Partial<Evidence>) => compareSimilar(evidence(input));
  it("one day is not enough evidence", () => {
    expect(compare({})).toEqual([]);
    expect(
      compare({
        tries: [
          { ...attempt("a", "2026-12-01", 5), at: new Date() },
          attempt("a", "2026-12-01", 1),
        ],
      }),
    ).toEqual([]);
  });

  it("compares the same practice, and never two different ones", () => {
    expect(
      compare({
        tries: [attempt("a", "2026-12-05", 4), attempt("a", "2026-12-01", 2)],
      }),
    ).toEqual([
      {
        source: "practice",
        name: "Task a",
        first: { day: "2026-12-01", right: 2, of: 5 },
        last: { day: "2026-12-05", right: 4, of: 5 },
        change: "more",
      },
    ]);
    expect(
      compare({
        tries: [attempt("a", "2026-12-05", 4), attempt("b", "2026-12-01", 2)],
      }),
    ).toEqual([]);
  });

  it("compares marks only for the same type and highest mark, for the student alone", () => {
    const mark = (day: string, given: number, over = {}) =>
      feedback(day, { mark: { given, outOf: 10 }, ...over });
    expect(
      compare({ feedback: [mark("2026-12-05", 7), mark("2026-12-01", 5)] }),
    ).toHaveLength(1);
    for (const other of [
      { type: "Speech" },
      { group: "Group A" },
      { mark: { given: 5, outOf: 20 } },
      { mark: null },
    ])
      expect(
        compare({
          feedback: [mark("2026-12-05", 7), mark("2026-12-01", 5, other)],
        }),
      ).toEqual([]);
  });

  it("compares a quiz topic only at the same difficulty and with enough questions", () => {
    const three: Outcome[] = ["right", "wrong", "wrong"];
    expect(
      compare({
        quizzes: [
          quiz("2026-12-05", [...three, "right"]),
          quiz("2026-12-01", three),
        ],
      })[0],
      // Not the same number of questions: the facts are shown, and no verdict.
    ).toMatchObject({ first: { right: 1, of: 3 }, change: null });
    expect(
      compare({
        quizzes: [
          quiz("2026-12-05", three, { difficulty: "hard" }),
          quiz("2026-12-01", three),
        ],
      }),
    ).toEqual([]);
    expect(
      compare({
        quizzes: [quiz("2026-12-05", ["right"]), quiz("2026-12-01", ["wrong"])],
      }),
    ).toEqual([]);
  });
});

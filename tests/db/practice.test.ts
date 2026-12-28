import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getDatabase } from "@/db";
import {
  aiUsage,
  practiceAiFeedback,
  practiceAttempts,
  studentProfiles,
} from "@/db/schema";
import { today } from "@/lib/today";
import type { Access } from "@/modules/access";
import { mockProvider } from "@/modules/ai/mock";
import type { AiSettings } from "@/modules/ai/settings";
import {
  archiveTask,
  assignTask,
  changeTask,
  createTask,
  endAssignment,
  listTasks,
  openTask,
  readPractised,
  readTask,
  type TaskInput,
} from "@/modules/practice";
import {
  askPracticeFeedback,
  PER_DAY,
  previewPracticeForAi,
  readPracticeAi,
} from "@/modules/practice-ai";
import {
  handInPractice,
  listOwnPractice,
  readOwnTask,
  readOwnTry,
} from "@/modules/practice/student";
import { createClass, type Class } from "./class";
import { courseOf } from "./quiz-class";
import { auditedActions, createInstitute } from "./world";

const tenantId = process.env.INSTITUTE_ID!;
let group: Class;
let other: Class;
let courseId: string;
let asha: Access;
let bala: Access;
beforeAll(async () => {
  await createInstitute(undefined, tenantId);
  group = await createClass(tenantId);
  other = await createClass(tenantId);
  courseId = await courseOf(group.teacher, group.batchId);
  [asha, bala] = group.students as [Access, Access];
});

const DENIED = /not_found|forbidden/;
const line = (over: Partial<TaskInput["items"][number]> = {}) => ({
  id: null,
  prompt: "She like tea.",
  choices: [],
  correct: null,
  accepted: "She likes tea.",
  example: "",
  explanation: "SECRET-WHY",
  ...over,
});
const grammar = (over: Partial<TaskInput> = {}): TaskInput => ({
  kind: "grammar",
  title: "He, she, it",
  topic: "Present simple",
  seconds: "60",
  items: [line()],
  ...over,
});
const speaking = () =>
  grammar({
    kind: "speaking",
    title: "My morning",
    topic: "Daily life",
    items: [
      line({
        prompt: "Tell us about your morning.",
        accepted: "",
        example: "SECRET-EXAMPLE",
      }),
    ],
  });
const make = async (input = grammar(), open = true) => {
  const id = await createTask(group.teacher, courseId, input);
  if (open) await openTask(group.teacher, id, true);
  return id;
};
async function hand(who: Access, id: string, answer: string) {
  const { rev, items } = await readOwnTask(who, id);
  const attemptId = randomUUID();
  await handInPractice(who, id, {
    attemptId,
    rev,
    answers: Object.fromEntries(items.map((item) => [item.id, answer])),
  });
  return attemptId;
}

describe("the teacher's side", () => {
  it.each([
    ["accepted", line({ accepted: " " }), "grammar"],
    ["prompt", line({ prompt: "" }), "grammar"],
    ["choices", line({ choices: ["a"], correct: 0 }), "vocabulary"],
    ["choices", line({ choices: ["a", "A"], correct: 0 }), "vocabulary"],
    ["correct", line({ choices: ["a", "b"] }), "vocabulary"],
    ["accepted", line({ accepted: "Too short" }), "sentence"],
    ["accepted", line({ accepted: "I am here now\nYou are" }), "sentence"],
    ["example", line({ accepted: "" }), "speaking"],
  ] as const)("asks for a better %s", async (field, item, kind) => {
    await expect(
      createTask(group.teacher, courseId, grammar({ kind, items: [item] })),
    ).rejects.toMatchObject({ issues: [{ path: [`items.0.${field}`] }] });
  });

  it("is shared by teachers of the course, and closed to everyone else", async () => {
    const id = await make();
    expect((await listTasks(group.teacher)).tasks.map((t) => t.id)).toContain(
      id,
    );
    for (const who of [other.teacher, group.director, asha])
      for (const work of [
        () => readTask(who, id),
        () => listTasks(who, courseId),
        () => createTask(who, courseId, grammar()),
        () => changeTask(who, id, grammar(), 1),
        () => openTask(who, id, false),
        () => archiveTask(who, id, true),
        () =>
          assignTask(who, id, {
            batchId: group.batchId,
            studentId: "",
            dueOn: "",
            note: "",
          }),
      ])
        await expect(work()).rejects.toThrow(DENIED);
  });

  it("gives it to one student or a batch, and takes it back", async () => {
    const id = await make(grammar(), false);
    const give = (studentId: string, over = {}) =>
      assignTask(group.teacher, id, {
        batchId: group.batchId,
        studentId,
        dueOn: today(),
        note: "Before Friday",
        ...over,
      });
    await expect(readOwnTask(asha, id)).rejects.toThrow("not_found");
    await give(asha.membershipId);
    await expect(give(asha.membershipId)).rejects.toThrow("They have it");
    await expect(give("", { dueOn: "2020-01-01" })).rejects.toThrow("today");
    await expect(give(other.students[0]!.membershipId)).rejects.toThrow(DENIED);
    await expect(give("", { batchId: other.batchId })).rejects.toThrow(DENIED);
    expect((await listOwnPractice(asha)).assigned[0]).toMatchObject({
      id,
      by: "Teacher One",
      note: "Before Friday",
      done: false,
    });
    // Another student of the batch does not see it, and is not told that it exists.
    expect((await listOwnPractice(bala)).assigned).toEqual([]);
    await expect(readOwnTask(bala, id)).rejects.toThrow("not_found");
    await hand(asha, id, "She likes tea");
    expect((await listOwnPractice(asha)).assigned[0]!.done).toBe(true);

    const [assignment] = (await readTask(group.teacher, id)).assignments;
    await expect(
      endAssignment(other.teacher, id, assignment!.id),
    ).rejects.toThrow(DENIED);
    await endAssignment(group.teacher, id, assignment!.id);
    expect((await listOwnPractice(asha)).assigned).toEqual([]);
    expect(await auditedActions(tenantId, id)).toEqual(
      expect.arrayContaining([
        "practice.created",
        "practice.assigned",
        "practice.unassigned",
      ]),
    );
  });

  it("two teachers cannot overwrite each other, and the kind stays", async () => {
    const id = await make();
    await changeTask(group.teacher, id, grammar({ title: "New" }), 1);
    await expect(changeTask(group.teacher, id, grammar(), 1)).rejects.toThrow(
      "in the meantime",
    );
    await expect(changeTask(group.teacher, id, speaking(), 2)).rejects.toThrow(
      "kind",
    );
  });
});

describe("the student's side", () => {
  it("shows no answer before handing in, and all of them after, with AI off", async () => {
    const id = await make();
    const page = await readOwnTask(asha, id);
    expect(JSON.stringify([page, await listOwnPractice(asha)])).not.toMatch(
      /likes|SECRET|accepted|explanation/,
    );
    const tryId = await hand(asha, id, "She likes tea");
    const mine = await readOwnTry(asha, tryId);
    expect(mine).toMatchObject({ counts: { right: 1, checked: 1 } });
    expect(mine.answers[0]).toMatchObject({
      outcome: "right",
      accepted: ["She likes tea."],
      explanation: "SECRET-WHY",
    });
  });

  it("a retry is a new attempt, handing in twice is one, and an attempt never changes", async () => {
    const id = await make();
    const { rev, items } = await readOwnTask(asha, id);
    const input = {
      attemptId: randomUUID(),
      rev,
      answers: { [items[0]!.id]: "She like tea" },
    };
    await handInPractice(asha, id, input);
    await handInPractice(asha, id, input);
    await expect(handInPractice(bala, id, input)).rejects.toThrow("not_found");
    await hand(asha, id, "She likes tea.");
    const { tries } = await readOwnTask(asha, id);
    expect(tries.map((one) => one.counts!.right)).toEqual([1, 0]);
    // The teacher changes the task: old attempts keep the words they were made with.
    await changeTask(
      group.teacher,
      id,
      grammar({ items: [line({ accepted: "Other" })] }),
      1,
    );
    await expect(
      handInPractice(asha, id, { ...input, attemptId: randomUUID() }),
    ).rejects.toThrow("just changed");
    expect((await readOwnTry(asha, tries[0]!.id)).counts!.right).toBe(1);
    await expect(
      getDatabase().withTenant(tenantId, ({ tx }) =>
        tx.update(practiceAttempts).set({ answers: {} }),
      ),
    ).rejects.toMatchObject({ cause: { code: "42501" } });
  });

  it("is private to the student and the teachers of their batches", async () => {
    const id = await make();
    const tryId = await hand(asha, id, "She likes tea.");
    expect((await readPractised(group.teacher, tryId)).studentName).toBe(
      "Asha Sample",
    );
    for (const who of [other.teacher, group.director, bala])
      await expect(readPractised(who, tryId)).rejects.toThrow(DENIED);
    for (const who of [bala, other.students[0]!, group.director])
      await expect(readOwnTry(who, tryId)).rejects.toThrow("not_found");
    await expect(readOwnTask(other.students[0]!, id)).rejects.toThrow(
      "not_found",
    );
  });

  it("an archived or closed practice is gone, and an empty one is not an attempt", async () => {
    const id = await make();
    await expect(hand(asha, id, "  ")).rejects.toThrow("at least one answer");
    await openTask(group.teacher, id, false);
    await expect(readOwnTask(asha, id)).rejects.toThrow("not_found");
    await openTask(group.teacher, id, true);
    await archiveTask(group.teacher, id, true);
    await expect(readOwnTask(asha, id)).rejects.toThrow("not_found");
  });
});

describe("AI practice feedback", () => {
  const settings: AiSettings = {
    provider: mockProvider,
    inputPrice: 1_000_000,
    outputPrice: 1_000_000,
    monthlyBudget: 1_000_000_000,
    under18: false,
  };
  const ANSWER = "I get up at six with Bala and call 0000000000.";
  let taskId: string;
  let tryId: string;
  beforeEach(async () => {
    taskId = await make(speaking());
    tryId = await hand(asha, taskId, ANSWER);
  });
  const send = async (who = asha, id = tryId, over = settings) =>
    askPracticeFeedback(
      who,
      id,
      (await previewPracticeForAi(who, id, over)).text,
      over,
    );
  const feedbackOf = async (who = asha, id = tryId) =>
    readPracticeAi(who, await readOwnTry(who, id), settings);
  const born = (who: Access, dateOfBirth: string | null) =>
    getDatabase().withTenant(tenantId, ({ tx }) =>
      tx
        .update(studentProfiles)
        .set({ dateOfBirth })
        .where(eq(studentProfiles.membershipId, who.membershipId)),
    );

  it("sends what the student saw, without names or numbers, and keeps only points about their words", async () => {
    const { text } = await previewPracticeForAi(asha, tryId, settings);
    expect(text).toContain("I get up at six");
    expect(text).not.toMatch(/Bala|0000000000|Asha/);
    await expect(
      askPracticeFeedback(asha, tryId, `${text} more`, settings),
    ).rejects.toThrow("has changed");
    await askPracticeFeedback(asha, tryId, text, settings);
    const { feedback } = await feedbackOf();
    expect(feedback).toMatchObject({
      points: [{ about: "structure", quote: "I get up at" }],
      tryNext: "Add one example from your own day.",
    });
    expect(JSON.stringify(feedback)).not.toMatch(/confident|8 out of 10/);
    // Asked again, nothing new is sent or paid.
    await askPracticeFeedback(asha, tryId, text, settings);
    const paid = await getDatabase().withTenant(tenantId, ({ tx }) =>
      tx.$count(aiUsage, eq(aiUsage.practiceAttemptId, tryId)),
    );
    expect(paid).toBe(1);
  });

  it("is in its own table, never changes, and says nothing in the attempt or the teacher's records", async () => {
    await send();
    expect((await readOwnTry(asha, tryId)).counts).toBeNull();
    await expect(
      getDatabase().withTenant(tenantId, ({ tx }) =>
        tx.update(practiceAiFeedback).set({ tryNext: "x" }),
      ),
    ).rejects.toMatchObject({ cause: { code: "42501" } });
  });

  it.each([
    ["under 18", "2015-01-01"],
    ["of unknown age", null],
  ])("sends nothing of a student %s", async (_, day) => {
    await born(asha, day);
    try {
      expect((await feedbackOf()).state).toBe("not_available");
      await expect(previewPracticeForAi(asha, tryId, settings)).rejects.toThrow(
        "not available",
      );
      await expect(
        askPracticeFeedback(asha, tryId, "x", settings),
      ).rejects.toThrow("not available");
      expect(
        (
          await readPracticeAi(asha, await readOwnTry(asha, tryId), {
            ...settings,
            under18: true,
          })
        ).state,
      ).toBe("ready");
    } finally {
      await born(asha, "1990-05-17");
    }
  });

  it("only the student asks, only about a speaking prompt, and only with something written", async () => {
    for (const who of [bala, group.teacher, group.director])
      await expect(previewPracticeForAi(who, tryId, settings)).rejects.toThrow(
        DENIED,
      );
    const other = await hand(asha, await make(), "She likes tea.");
    await expect(previewPracticeForAi(asha, other, settings)).rejects.toThrow(
      DENIED,
    );
    const short = await hand(asha, taskId, "Good morning.");
    await expect(previewPracticeForAi(asha, short, settings)).rejects.toThrow(
      "too short",
    );
  });

  it("stops at the daily number, the budget, and when AI is off", async () => {
    await expect(
      previewPracticeForAi(asha, tryId, { ...settings, monthlyBudget: 0 }),
    ).rejects.toThrow("budget is used up");
    await expect(previewPracticeForAi(asha, tryId, null)).rejects.toThrow(
      "switched off",
    );
    const mine = bala;
    for (let i = 0; i < PER_DAY; i++)
      await send(mine, await hand(mine, taskId, ANSWER));
    const last = await hand(mine, taskId, ANSWER);
    expect((await feedbackOf(mine, last)).state).toBe("day_used");
    await expect(send(mine, last)).rejects.toThrow("5 times a day");
  });

  it("the daily limit holds when several are sent at the same moment", async () => {
    const mine = group.students[2]!;
    const tries: string[] = [];
    for (let i = 0; i < PER_DAY + 3; i++)
      tries.push(await hand(mine, taskId, ANSWER));
    const results = await Promise.allSettled(tries.map((id) => send(mine, id)));
    expect(results.filter((one) => one.status === "fulfilled")).toHaveLength(
      PER_DAY,
    );
  });

  it("an answer with nothing usable gives no feedback at all", async () => {
    const bad: AiSettings = {
      ...settings,
      provider: {
        model: "bad",
        complete: async () => ({
          text: '{"points":[],"try_next":"Well done"}',
          usage: { inputTokens: 1, outputTokens: 1 },
        }),
      },
    };
    await expect(send(asha, tryId, bad)).rejects.toThrow("could not be used");
    expect((await feedbackOf()).feedback).toBeNull();
  });
});

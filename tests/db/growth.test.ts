import { randomUUID } from "node:crypto";
import { beforeAll, expect, it } from "vitest";
import { getDatabase } from "@/db";
import { growthStepChanges } from "@/db/schema";
import type { Access } from "@/modules/access";
import { approveAndShare } from "@/modules/evaluations/feedback";
import {
  changeStep,
  readGrowthCounts,
  readOwnGrowth,
  readStudentGrowth,
} from "@/modules/growth";
import { assignTask, createTask, openTask } from "@/modules/practice";
import { handInPractice, readOwnTask } from "@/modules/practice/student";
import { closeNow } from "@/modules/quizzes";
import { readOwnQuiz, saveAnswer, startQuiz } from "@/modules/quizzes/student";
import { createClass, WORDS, type Class } from "./class";
import { courseOf, fillBank, publishedQuiz } from "./quiz-class";
import { auditedActions, createInstitute } from "./world";

const tenantId = process.env.INSTITUTE_ID!;
let group: Class;
let other: Class;
let asha: Access;
let bala: Access;
let quizId: string;
let taskId: string;
beforeAll(async () => {
  await createInstitute(undefined, tenantId);
  group = await createClass(tenantId);
  other = await createClass(tenantId);
  [asha, bala] = group.students as [Access, Access];
  // One of each source: feedback with a mark, a quiz, and practice.
  const activity = await group.start("individual", { showMarks: "yes" });
  const noteId = await group.note(activity, "Asha Sample", undefined, 7);
  await approveAndShare(group.teacher, noteId, {
    ...WORDS,
    reason: "",
    basedOn: null,
    seen: 0,
  });
  await fillBank(group);
  ({ id: quizId } = await publishedQuiz(group));
  await startQuiz(asha, quizId);
  const { attemptId, questions } = (await readOwnQuiz(asha, quizId)).writing!;
  for (const question of questions)
    if (question.choices)
      await saveAnswer(asha, attemptId, { questionId: question.id, answer: 0 });
  taskId = await createTask(
    group.teacher,
    await courseOf(group.teacher, group.batchId),
    {
      kind: "grammar",
      title: "Ask politely",
      topic: "Polite requests",
      seconds: "60",
      items: [
        {
          id: null,
          prompt: "Give me a pen.",
          choices: [],
          correct: null,
          accepted: "Could I have a pen?",
          example: "",
          explanation: "",
        },
      ],
    },
  );
});
const DENIED = /not_found|forbidden/;
const sources = async () =>
  (await readOwnGrowth(asha)).timeline.map((entry) => entry.source);
const keys = async () =>
  (await readOwnGrowth(asha)).steps.map((step) => step.key.split(":")[0]);

it("a quiz is not in the profile before it closes", async () => {
  expect(await sources()).toEqual(["feedback", "mark"]);
  expect(await keys()).toEqual(["feedback"]);
  await closeNow(group.teacher, quizId);
  expect((await sources()).sort()).toEqual(["feedback", "mark", "quiz"]);
  expect(await keys()).toEqual(["feedback", "quiz"]);
});

it("the student and the teacher see the same, and nobody else sees anything", async () => {
  const { removed, name, ...seen } = await readStudentGrowth(
    group.teacher,
    asha.membershipId,
  );
  expect(seen).toEqual(await readOwnGrowth(asha));
  expect({ removed, name }).toEqual({ removed: [], name: "Asha Sample" });
  // The teacher's note itself is not in it.
  expect(JSON.stringify(seen)).not.toContain("grammar mistakes");
  for (const who of [other.teacher, group.director, bala, asha])
    await expect(readStudentGrowth(who, asha.membershipId)).rejects.toThrow(
      DENIED,
    );
  for (const who of [group.teacher, group.director])
    await expect(readOwnGrowth(who)).rejects.toThrow(DENIED);
  expect((await readOwnGrowth(bala)).timeline).toEqual([]);
});

it("a teacher changes, removes and puts back a suggestion, for this student only", async () => {
  const [, quiz] = (await readOwnGrowth(asha)).steps;
  const change = (
    input: Parameters<typeof changeStep>[3],
    who = group.teacher,
  ) => changeStep(who, asha.membershipId, quiz!.key, input);
  for (const who of [other.teacher, group.director, asha])
    await expect(change({ change: "removed" }, who)).rejects.toThrow(DENIED);
  await expect(change({ change: "changed", text: " " })).rejects.toThrow();
  await change({ change: "changed", text: "Read page 2 again" });
  expect((await readOwnGrowth(asha)).steps[1]).toMatchObject({
    text: "Read page 2 again",
    changedBy: "Teacher One",
  });
  await change({ change: "removed" });
  expect(await keys()).toEqual(["feedback"]);
  expect(
    (await readStudentGrowth(group.teacher, asha.membershipId)).removed,
  ).toHaveLength(1);
  await change({ change: "restored" });
  expect((await readOwnGrowth(asha)).steps[1]).toMatchObject({ text: null });
  await expect(
    changeStep(group.teacher, asha.membershipId, "quiz:made-up", {
      change: "removed",
    }),
  ).rejects.toThrow("not there any more");
  expect(await auditedActions(tenantId, asha.membershipId)).toEqual(
    expect.arrayContaining(["growth_step.changed", "growth_step.removed"]),
  );
  await expect(
    getDatabase().withTenant(tenantId, ({ tx }) =>
      tx.update(growthStepChanges).set({ key: "x" }),
    ),
  ).rejects.toMatchObject({ cause: { code: "42501" } });
});

it("practice that a teacher gave comes first, and practising the topic answers the quiz", async () => {
  await openTask(group.teacher, taskId, true);
  // Offered to all: it goes with the topic of the quiz.
  expect((await readOwnGrowth(asha)).steps[1]).toMatchObject({ taskId });
  await assignTask(group.teacher, taskId, {
    batchId: group.batchId,
    studentId: asha.membershipId,
    dueOn: "",
    note: "",
  });
  expect(await keys()).toEqual(["assigned", "feedback", "quiz"]);
  await expect(
    changeStep(group.teacher, asha.membershipId, `assigned:${taskId}`, {
      change: "removed",
    }),
  ).rejects.toThrow("Take it back");
  const { rev, items } = await readOwnTask(asha, taskId);
  await handInPractice(asha, taskId, {
    attemptId: randomUUID(),
    rev,
    answers: { [items[0]!.id]: "Could I have a pen" },
  });
  expect(await keys()).toEqual(["feedback"]);
  expect((await sources())[0]).toBe("practice");
});

it("the Director gets numbers only", async () => {
  const counts = await readGrowthCounts(group.director);
  expect(counts.quizStudents).toBeGreaterThanOrEqual(1);
  expect(
    Object.values(counts).every((value) => typeof value === "number"),
  ).toBe(true);
  for (const who of [group.teacher, asha])
    await expect(readGrowthCounts(who)).rejects.toThrow("forbidden");
});

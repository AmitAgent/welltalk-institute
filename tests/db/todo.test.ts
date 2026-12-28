import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDatabase } from "@/db";
import { addDays } from "@/lib/dates";
import { today } from "@/lib/today";
import type { Access } from "@/modules/access";
import { endPlace, listPlacesNow } from "@/modules/batches";
import {
  approveAndShare,
  readEvaluation,
} from "@/modules/evaluations/feedback";
import {
  listOwnFeedback,
  markFeedbackOpened,
  readOwnFeedback,
} from "@/modules/evaluations/student";
import { assignTask, createTask } from "@/modules/practice";
import { handInPractice, readOwnTask } from "@/modules/practice/student";
import { readOwnQuiz, startQuiz, submitQuiz } from "@/modules/quizzes/student";
import {
  approveVersion,
  createResource,
  publish,
  readResource,
  saveSection,
  stateOf,
} from "@/modules/resources";
import { readTodo } from "@/modules/todo";
import { createClass, WORDS, type Class } from "./class";
import { courseOf, fillBank, later, publishedQuiz } from "./quiz-class";
import { createInstitute, type Institute } from "./world";

let here: Institute;
let elsewhere: Institute;
let group: Class;
let asha: Access;
let bala: Access;
beforeAll(async () => {
  [here, elsewhere] = [await createInstitute(), await createInstitute()];
  group = await createClass(here.tenantId);
  [asha, bala] = group.students as [Access, Access];
  await fillBank(group);
});
afterAll(() => getDatabase().close());

const titles = async (who: Access, now?: Date) =>
  (await readTodo(who, now)).todos.map((one) => `${one.kind}: ${one.title}`);

async function practice(title: string) {
  return createTask(
    group.teacher,
    await courseOf(group.teacher, group.batchId),
    {
      kind: "grammar",
      title,
      topic: "Past tense",
      seconds: "60",
      items: [
        {
          id: null,
          prompt: "I go home.",
          choices: [],
          correct: null,
          accepted: "I went home.",
          example: "",
          explanation: "",
        },
      ],
    },
  );
}
const give = (taskId: string, studentId: string, dueOn = "") =>
  assignTask(group.teacher, taskId, {
    batchId: group.batchId,
    studentId,
    note: "",
    dueOn,
  });
const share = (id: string, over = {}) =>
  approveAndShare(group.teacher, id, {
    ...WORDS,
    reason: "",
    basedOn: null,
    seen: 0,
    ...over,
  });

describe("To do", () => {
  let evaluation: string;
  let quiz: string;
  let due: string;

  it("is empty when nothing waits", async () => {
    expect(await readTodo(asha)).toEqual({
      todos: [],
      newMaterial: [],
      feedback: [],
    });
  });

  it("holds open quizzes, given practice and unopened feedback, and what closes first comes first", async () => {
    evaluation = await group.note(await group.start(), "Asha Sample", "Good");
    await share(evaluation);
    due = await practice("For tomorrow");
    await give(due, "", addDays(today(), 1));
    await give(await practice("Without a day"), asha.membershipId);
    // Not hers: given to someone else, and never given to anyone.
    await give(await practice("Only for Bala"), bala.membershipId);
    await practice("Given to nobody");
    quiz = (await publishedQuiz(group)).id;
    expect(await titles(asha)).toEqual([
      expect.stringMatching(/^quiz: /),
      "practice: For tomorrow",
      "feedback: Phones in class",
      "practice: Without a day",
    ]);
    expect(await titles(bala)).toEqual([
      expect.stringMatching(/^quiz: /),
      "practice: For tomorrow",
      "practice: Only for Bala",
    ]);
  });

  it("gives nobody else's, not to a teacher, and not to another institute", async () => {
    const everything = JSON.stringify(await readTodo(bala));
    expect(everything).not.toContain(evaluation);
    expect(everything).not.toContain("Without a day");
    await expect(readTodo(group.teacher)).rejects.toThrow("forbidden");
    await expect(readTodo(group.director)).rejects.toThrow("forbidden");
    const other = await createClass(elsewhere.tenantId);
    expect((await readTodo(other.students[0]!)).todos).toEqual([]);
  });

  it("finished work leaves by itself", async () => {
    await startQuiz(asha, quiz);
    expect((await readTodo(asha)).todos[0]).toMatchObject({ writing: true });
    await submitQuiz(asha, (await readOwnQuiz(asha, quiz)).writing!.attemptId);
    const { rev, items } = await readOwnTask(asha, due);
    await handInPractice(asha, due, {
      attemptId: randomUUID(),
      rev,
      answers: { [items[0]!.id]: "I went home." },
    });
    expect(await titles(asha)).toEqual([
      "feedback: Phones in class",
      "practice: Without a day",
    ]);
    // Nobody did the quiz for Bala, and it leaves when it closes.
    expect(await titles(bala, later(24 * 60 * 3))).not.toContainEqual(
      expect.stringMatching(/^quiz/),
    );
  });

  it("feedback leaves when it is opened, and comes back once when it is corrected", async () => {
    const { feedback } = await readOwnFeedback(asha, evaluation);
    // Someone else's browser cannot open it for her.
    await markFeedbackOpened(bala, [feedback.shareId]);
    expect((await listOwnFeedback(asha))[0]!.opened).toBe(false);
    const shared = (await readEvaluation(group.teacher, evaluation))
      .feedback[0]!;
    await share(evaluation, {
      didWell: "Your content was very good.",
      basedOn: shared.id,
      seen: 1,
      reason: "Better words",
    });
    // The page still showed the first version.
    await markFeedbackOpened(asha, [feedback.shareId]);
    expect(await titles(asha)).toContain("feedback: Phones in class");
    const { shareId } = (await readOwnFeedback(asha, evaluation)).feedback;
    for (let i = 0; i < 2; i++) await markFeedbackOpened(asha, [shareId]);
    expect(await titles(asha)).toEqual(["practice: Without a day"]);
    await expect(markFeedbackOpened(group.teacher, [shareId])).rejects.toThrow(
      "forbidden",
    );
  });

  it("new material is listed apart for a week", async () => {
    const id = await createResource(group.teacher, group.batchId, {
      title: "Polite words",
      level: "",
      description: "Asking politely.",
    });
    await saveSection(group.teacher, id, {
      key: null,
      rev: 0,
      kind: "vocabulary",
      title: "Words",
      items: [{ text: "borrow", more: "take and give back" }],
    });
    const { versions } = await readResource(group.teacher, id);
    await approveVersion(group.teacher, id, stateOf(versions[0]!.sections));
    expect((await readTodo(asha)).newMaterial).toEqual([]);
    await publish(group.teacher, id, { withFile: false });
    const { newMaterial, todos } = await readTodo(asha);
    expect(newMaterial).toMatchObject([{ id, title: "Polite words" }]);
    expect(JSON.stringify(todos)).not.toContain(id);
    expect((await readTodo(asha, later(8 * 24 * 60))).newMaterial).toEqual([]);
  });

  it("nothing from a batch they have left", async () => {
    const next = await group.note(await group.start(), "Bala Sample", "Good");
    await share(next);
    expect((await titles(bala)).length).toBeGreaterThan(2);
    const place = (await listPlacesNow(group.director, "student")).find(
      (one) => one.personId === bala.membershipId,
    )!;
    await endPlace(group.director, "student", place.id);
    const left = await readTodo(bala);
    expect(left).toMatchObject({ todos: [], newMaterial: [] });
    // What the teacher said to them stays theirs to read.
    expect(left.feedback).toHaveLength(1);
    // The feedback itself stays theirs.
    expect(await listOwnFeedback(bala)).toHaveLength(1);
  });
});

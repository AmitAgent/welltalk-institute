import { randomUUID } from "node:crypto";
import { beforeAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDatabase } from "@/db";
import { studentProfiles } from "@/db/schema";
import { setActivityStatus } from "@/modules/activities";
import {
  createBatch,
  endPlace,
  listPlacesNow,
  readBatch,
} from "@/modules/batches";
import { approveAndShare } from "@/modules/evaluations/feedback";
import { readOverview } from "@/modules/overview";
import { removeAccess } from "@/modules/people";
import { assignTask, createTask } from "@/modules/practice";
import { handInPractice, readOwnTask } from "@/modules/practice/student";
import { readOwnQuiz, saveAnswer, startQuiz } from "@/modules/quizzes/student";
import { createClass, WORDS, type Class } from "./class";
import { courseOf, fillBank, later, publishedQuiz } from "./quiz-class";
import { addMember, createInstitute } from "./world";

let group: Class;
let tenantId: string;
/** An institute of its own, so every number can be told exactly. */
beforeAll(async () => {
  ({ tenantId } = await createInstitute());
  group = await createClass(tenantId);
});
const overview = (now?: Date) => readOverview(group.director, now);
const mine = async (now?: Date) =>
  (await overview(now)).batches.find((batch) => batch.id === group.batchId)!;
const share = (id: string) =>
  approveAndShare(group.teacher, id, {
    ...WORDS,
    didWell: "SECRET shared words",
    reason: "",
    basedOn: null,
    seen: 0,
  });

it("counts feedback once for each student or group, and shows notes that wait more than three days", async () => {
  const single = await group.start();
  await share(await group.note(single, "Asha Sample", "SECRET note", 4));
  await group.note(single, "Bala Sample", "SECRET note", 3);
  const debate = await group.start("group", { title: "Second debate" });
  await share(await group.note(debate, "Group A", "SECRET note"));
  await group.note(debate, "Group B", "SECRET note");
  // Extra feedback for a member counts neither as done nor as missing.
  await share(await group.note(debate, "Chitra Sample", "SECRET note"));
  await setActivityStatus(group.teacher, debate, "completed");
  const { activities } = await mine();
  expect(
    activities.map(({ id, shared, expected }) => [id, shared, expected]),
  ).toEqual(
    expect.arrayContaining([
      [single, 1, 3],
      [debate, 1, 2],
    ]),
  );
  expect(activities).toHaveLength(2);
  expect((await overview()).late).toEqual([]);
  expect((await overview(later(3 * 24 * 60 - 5))).late).toEqual([]);
  const { late } = await overview(later(3 * 24 * 60 + 5));
  expect(late).toHaveLength(2);
  expect(late).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        id: single,
        notes: 1,
        teachers: ["Teacher One"],
      }),
      expect.objectContaining({ id: debate, notes: 1 }),
    ]),
  );
});

it("counts quizzes and practice by who did them", async () => {
  const [asha, bala] = group.students;
  await fillBank(group);
  const { id: quiz } = await publishedQuiz(group);
  // Not open yet, so nobody was given it.
  await publishedQuiz(group, {
    opensAt: "2030-01-01T10:00",
    closesAt: "2030-01-01T11:00",
  });
  await startQuiz(asha!, quiz);
  const { attemptId, questions } = (await readOwnQuiz(asha!, quiz)).writing!;
  await saveAnswer(asha!, attemptId, {
    questionId: questions.find((one) => !one.choices)!.id,
    answer: "SECRET answer",
  });
  const task = await createTask(
    group.teacher,
    await courseOf(group.teacher, group.batchId),
    {
      kind: "grammar",
      title: "Say it in the past",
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
  const give = (studentId: string) =>
    assignTask(group.teacher, task, {
      batchId: group.batchId,
      studentId,
      note: "SECRET message",
      dueOn: "",
    });
  await give("");
  const { rev, items } = await readOwnTask(bala!, task);
  // Twice by the same student is one student.
  for (let i = 0; i < 2; i++)
    await handInPractice(bala!, task, {
      attemptId: randomUUID(),
      rev,
      answers: { [items[0]!.id]: "SECRET answer" },
    });
  await give(asha!.membershipId);
  const { quizzes, practice } = await mine();
  expect(quizzes.map(({ id, doneBy }) => [id, doneBy])).toEqual([[quiz, 1]]);
  expect(practice.map(({ givenTo, doneBy }) => [givenTo, doneBy])).toEqual([
    [1, 0],
    [3, 1],
  ]);
});

it("names who and what needs the Director, and lets go when it is settled", async () => {
  const before = await overview();
  const ids = (list: { id: string }[]) => list.map((one) => one.id);
  const { courseId } = await readBatch(group.director, group.batchId);
  const empty = await createBatch(group.director, {
    courseId,
    name: "Without anyone",
    startsOn: "",
    endsOn: "",
  });
  const { membershipId: added } = await addMember(
    tenantId,
    ["student"],
    "Sample New",
  );
  const now = await overview();
  expect(ids(now.withoutTeacher).sort()).toEqual(
    [...ids(before.withoutTeacher), empty].sort(),
  );
  for (const list of [now.withoutBatch, now.withoutLogin, now.missingDetails])
    expect(ids(list)).toContain(added);
  // A student whose place has ended needs a batch again. One without access needs nothing.
  const chitra = group.students[2]!.membershipId;
  expect(ids(now.withoutBatch)).not.toContain(chitra);
  const place = (await listPlacesNow(group.director, "student")).find(
    (one) => one.personId === chitra,
  )!;
  await endPlace(group.director, "student", place.id);
  expect(ids((await overview()).withoutBatch)).toContain(chitra);
  await removeAccess(group.director, chitra);
  const after = await overview();
  expect(ids(after.withoutBatch)).not.toContain(chitra);
  expect(ids(after.withoutLogin)).not.toContain(chitra);
  // A birth date that makes the student a child asks for consent.
  await getDatabase().withTenant(tenantId, ({ tx }) =>
    tx
      .update(studentProfiles)
      .set({ dateOfBirth: `${new Date().getUTCFullYear() - 15}-01-31` })
      .where(eq(studentProfiles.membershipId, group.students[1]!.membershipId)),
  );
  expect((await overview()).missingDetails).toContainEqual(
    expect.objectContaining({ name: "Bala Sample", needs: "consent" }),
  );
});

it("holds no word of a note, feedback, answer or message, and is for the Director of this institute only", async () => {
  expect(JSON.stringify(await overview(later(5 * 24 * 60)))).not.toMatch(
    /SECRET|answer|mark/i,
  );
  for (const who of [group.teacher, group.students[0]!])
    await expect(readOverview(who)).rejects.toThrow("forbidden");
  const other = await createClass((await createInstitute()).tenantId);
  const elsewhere = JSON.stringify(await readOverview(other.director));
  for (const id of [group.batchId, group.students[0]!.membershipId])
    expect(elsewhere).not.toContain(id);
});

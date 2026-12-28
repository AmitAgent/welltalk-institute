import { afterAll, beforeAll, expect, it } from "vitest";
import { getDatabase } from "@/db";
import type { Access } from "@/modules/access";
import { today } from "@/lib/today";
import { writeAudit } from "@/modules/audit";
import { ACTIVITY_PAGE, listActivity } from "@/modules/audit/activity";
import { addPlaces, createBatch, createCourse } from "@/modules/batches";
import { createTask, assignTask } from "@/modules/practice";
import { addOral } from "@/modules/quizzes/oral";
import { createResource } from "@/modules/resources";
import { createClass } from "./class";
import { fillBank, publishedQuiz } from "./quiz-class";
import { addMember, createInstitute, type Institute } from "./world";

let here: Institute;
let elsewhere: Institute;
let director: Access;
let teacher: Access;

/** The Director of an institute with a quiz, a question, practice, material and a question asked in class. */
async function fullDirector() {
  const { tenantId } = await createInstitute();
  const group = await createClass(tenantId);
  const courseId = await fillBank(group);
  await publishedQuiz(group);
  const taskId = await createTask(group.teacher, courseId, {
    kind: "speaking",
    title: "My morning",
    topic: "Daily life",
    seconds: "60",
    items: [
      {
        id: null,
        prompt: "Tell us about your morning.",
        choices: [],
        correct: null,
        accepted: "",
        example: "I wake up at six.",
        explanation: "",
      },
    ],
  });
  await assignTask(group.teacher, taskId, {
    batchId: group.batchId,
    studentId: "",
    note: "",
    dueOn: "",
  });
  await createResource(group.teacher, group.batchId, {
    title: "Polite words",
    level: "",
    description: "Asking politely.",
  });
  await addOral(group.teacher, group.batchId, {
    studentId: group.students[0]!.membershipId,
    topic: "Polite requests",
    question: "",
    result: "right",
  });
  return group.director;
}

beforeAll(async () => {
  [here, elsewhere] = [await createInstitute(), await createInstitute()];
  director = await addMember(here.tenantId, ["director"], "Director Name");
  teacher = await addMember(here.tenantId, ["teacher"], "Teacher Name");
});
afterAll(() => getDatabase().close());

it("says who did what to whom, newest first", async () => {
  const courseId = await createCourse(director, { name: "Course" });
  const batchId = await createBatch(director, {
    courseId,
    name: "Morning",
    startsOn: "",
    endsOn: "",
  });
  await addPlaces(director, "teacher", {
    batchId,
    personIds: [teacher.membershipId],
    startsOn: today(),
    lastDay: "",
  });
  const { entries, next } = await listActivity(director);
  expect(entries.map((e) => [e.action, e.about, e.actor])).toEqual([
    ["teacher_assignment.created", "Teacher Name, Morning", "Director Name"],
    ["batch.created", "Morning", "Director Name"],
    ["course.created", "Course", "Director Name"],
    ["institute.created", "Sample institute", null],
  ]);
  expect(next).toBeNull();
});

it("shows every entry once across pages, also when many share one moment", async () => {
  await getDatabase().withTenant(here.tenantId, async (scope) => {
    for (let n = 0; n < ACTIVITY_PAGE + 20; n++)
      await writeAudit(scope, {
        actorMembershipId: null,
        action: "person.changed",
        resourceType: "person",
        resourceId: teacher.membershipId,
      });
  });
  const seen: string[] = [];
  let before: string | undefined;
  do {
    const page = await listActivity(director, before);
    seen.push(...page.entries.map((entry) => entry.id));
    before = page.next ?? undefined;
  } while (before);
  expect(seen).toHaveLength(ACTIVITY_PAGE + 24);
  expect(new Set(seen).size).toBe(seen.length);
});

it("every kind of record has a name in the log", async () => {
  const { entries } = await listActivity(await fullDirector());
  expect(entries.length).toBeGreaterThan(5);
  expect(entries.filter((entry) => entry.about === "Unknown")).toEqual([]);
});

it("is for the Director of this institute only", async () => {
  await expect(listActivity(teacher)).rejects.toThrow("forbidden");
  const student = await addMember(here.tenantId, ["student"]);
  await expect(listActivity(student)).rejects.toThrow("forbidden");
  await expect(listActivity(director, "1")).rejects.toThrow("not_found");
  // Another institute's entry as the starting point shows nothing of either.
  const other = await listActivity({
    ...director,
    tenantId: elsewhere.tenantId,
  });
  expect(await listActivity(director, other.entries[0]!.id)).toEqual({
    entries: [],
    next: null,
  });
});

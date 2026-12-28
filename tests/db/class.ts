import { getDatabase } from "@/db";
import { studentProfiles, type Role } from "@/db/schema";
import { today } from "@/lib/today";
import type { Access } from "@/modules/access";
import {
  createActivity,
  readActivity,
  savePeople,
  setActivityStatus,
  type ActivityInput,
} from "@/modules/activities";
import { addPlaces, createBatch, createCourse } from "@/modules/batches";
import { readNotes, saveNote } from "@/modules/evaluations/notes";
import { addMember } from "./world";

export const NOTE =
  "Content good, grammar mistakes, expression needs improvement";
export const WORDS = {
  didWell: "Your content was good.",
  workOn: "Check your grammar.",
  nextStep: "Say it again in three short sentences.",
};

/** A batch with one teacher and three students, in an institute that exists. */
export async function createClass(tenantId: string) {
  /** Students are adults unless the test says when they were born. */
  async function add(
    roles: Role[],
    name: string,
    dateOfBirth: string | null = "1990-05-17",
  ) {
    const person = await addMember(tenantId, roles, name);
    if (roles.includes("student"))
      await getDatabase().withTenant(tenantId, ({ tx }) =>
        tx.insert(studentProfiles).values({
          tenantId,
          membershipId: person.membershipId,
          phone: "0000000000",
          dateOfBirth,
        }),
      );
    return person;
  }
  const director = await add(["director"], "Director");
  const teacher = await add(["teacher"], "Teacher One");
  const students: Access[] = [];
  for (const name of ["Asha Sample", "Bala Sample", "Chitra Sample"])
    students.push(await add(["student"], name));
  const courseId = await createCourse(director, { name: "Course" });
  const batchId = await createBatch(director, {
    courseId,
    name: "Morning Batch",
    startsOn: "",
    endsOn: "",
  });
  const put = (kind: "teacher" | "student", who: Access[]) =>
    addPlaces(director, kind, {
      batchId,
      personIds: who.map((person) => person.membershipId),
      startsOn: today(),
      lastDay: "",
    });
  await put("teacher", [teacher]);
  await put("student", students);

  /** Started, with everyone on the list. In a group activity Asha and Bala are Group A and Chitra is Group B. */
  async function start(
    mode: "individual" | "group" = "individual",
    over: Partial<ActivityInput> = {},
  ) {
    const id = await createActivity(teacher, batchId, {
      title: "Phones in class",
      type: "Debate",
      heldOn: today(),
      instructions: "",
      mode,
      criteria: "",
      maxMark: "10",
      ...over,
    });
    if (mode === "group") {
      const { people } = await readActivity(teacher, id);
      await savePeople(teacher, id, {
        groups: [
          { key: "a", name: "Group A" },
          { key: "b", name: "Group B" },
        ],
        people: people.map((person, i) => ({
          id: person.id,
          group: i < 2 ? "a" : "b",
          presenter: i === 0,
          absent: false,
        })),
      });
    }
    await setActivityStatus(teacher, id, "in_progress");
    return id;
  }

  /** Who the note is about, by the name of the student or group. */
  async function about(activityId: string, name: string) {
    const { targets } = await readNotes(teacher, activityId);
    const target = targets.find((t) => t.name === name)!;
    return { activityId, kind: target.kind, targetId: target.id };
  }

  /** A finished note. Returns the evaluation's id. */
  async function note(
    activityId: string,
    name: string,
    text = NOTE,
    mark: number | null = null,
  ) {
    const result = await saveNote(
      teacher,
      await about(activityId, name),
      { note: text, tags: [], mark },
      { base: 0, finish: true },
    );
    if (!result.ok) throw new Error("note not saved");
    return result.saved.evaluationId!;
  }
  return { director, teacher, students, batchId, put, add, start, about, note };
}
export type Class = Awaited<ReturnType<typeof createClass>>;

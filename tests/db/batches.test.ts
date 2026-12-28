import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDatabase } from "@/db";
import { addDays } from "@/lib/dates";
import type { Access } from "@/modules/access";
import {
  addPlaces,
  archiveBatch,
  archiveCourse,
  changeBatch,
  changeCourse,
  changePlaceDates,
  createBatch,
  createCourse,
  endPlace,
  listCoursesAndBatches,
  listOwnBatches,
  listPlacesNow,
  listTaughtBatches,
  moveStudent,
  placesOfPerson,
  readBatch,
  readCourse,
  readPlace,
  readTaughtBatch,
} from "@/modules/batches";
import { today } from "@/lib/today";
import { removeAccess } from "@/modules/people";
import {
  addMember,
  auditedActions,
  createInstitute,
  type Institute,
} from "./world";

let here: Institute;
let elsewhere: Institute;
let director: Access;
let teacher: Access;
let student: Access;
let courseId: string;

const add = (roles: Parameters<typeof addMember>[1], name?: string) =>
  addMember(here.tenantId, roles, name);
const newBatch = (name = "Batch") =>
  createBatch(director, { courseId, name, startsOn: "", endsOn: "" });
const put = (
  kind: "teacher" | "student",
  batchId: string,
  who: Access,
  startsOn = today(),
  lastDay = "",
) =>
  addPlaces(director, kind, {
    batchId,
    personIds: [who.membershipId],
    startsOn,
    lastDay,
  });
const studentsOf = async (batchId: string) =>
  (await readBatch(director, batchId)).students;

beforeAll(async () => {
  [here, elsewhere] = [await createInstitute(), await createInstitute()];
  director = await add(["director"]);
  teacher = await add(["teacher"], "Teacher One");
  student = await add(["student"], "Student One");
  courseId = await createCourse(director, { name: "Course" });
});
afterAll(() => getDatabase().close());

describe("courses and batches", () => {
  it("are created, changed, archived and restored, and each step is recorded", async () => {
    const course = await createCourse(director, { name: "  Speaking " });
    await changeCourse(director, course, { name: "Speaking 1" });
    expect((await readCourse(director, course)).name).toBe("Speaking 1");
    const input = {
      courseId: course,
      name: "Morning",
      startsOn: "2026-06-01",
      endsOn: "",
    };
    const batch = await createBatch(director, input);
    await changeBatch(director, batch, { ...input, endsOn: "2026-08-31" });
    await expect(archiveCourse(director, course, true)).rejects.toThrow(
      /Archive its batches first/,
    );
    await archiveBatch(director, batch, true);
    await archiveCourse(director, course, true);
    await expect(archiveBatch(director, batch, false)).rejects.toThrow(
      /course is archived/,
    );
    await expect(createBatch(director, input)).rejects.toThrow(/archived/);
    await archiveCourse(director, course, false);
    await archiveBatch(director, batch, false);
    expect(await readBatch(director, batch)).toMatchObject({
      name: "Morning",
      endsOn: "2026-08-31",
      archived: false,
    });
    expect(await auditedActions(here.tenantId, batch)).toEqual([
      "batch.created",
      "batch.changed",
      "batch.archived",
      "batch.restored",
    ]);
    expect(await auditedActions(here.tenantId, course)).toEqual([
      "course.created",
      "course.changed",
      "course.archived",
      "course.restored",
    ]);
  });

  it("refuse an empty name, impossible dates and an unknown course", async () => {
    const good = { courseId, name: "B", startsOn: "", endsOn: "" };
    for (const wrong of [
      { ...good, name: "  " },
      { ...good, startsOn: "2026-02-30" },
      { ...good, startsOn: "2026-06-02", endsOn: "2026-06-01" },
      { ...good, courseId: "" },
    ])
      await expect(createBatch(director, wrong)).rejects.toThrow();
    await expect(
      createBatch(director, { ...good, courseId: randomUUID() }),
    ).rejects.toThrow("not_found");
  });
});

describe("who is in a batch", () => {
  it("a teacher sees it from the first day to the last day, and never after", async () => {
    const batch = await newBatch();
    const [past, now, future] = [
      await add(["teacher"]),
      await add(["teacher"]),
      await add(["teacher"]),
    ];
    const day = today();
    await put("teacher", batch, past, addDays(day, -9), addDays(day, -1));
    await put("teacher", batch, now, addDays(day, -9), day);
    await put("teacher", batch, future, addDays(day, 1));
    expect(await listTaughtBatches(past)).toEqual([]);
    expect((await listTaughtBatches(now)).map((b) => b.id)).toEqual([batch]);
    expect(await listTaughtBatches(future)).toEqual([]);
    for (const other of [past, future])
      await expect(readTaughtBatch(other, batch)).rejects.toThrow("not_found");
  });

  it("ending works at once, and stays in the history", async () => {
    const batch = await newBatch();
    await put("teacher", batch, teacher);
    const [place] = (await readBatch(director, batch)).teachers;
    expect((await readTaughtBatch(teacher, batch)).name).toBe("Batch");
    await endPlace(director, "teacher", place!.id);
    await expect(readTaughtBatch(teacher, batch)).rejects.toThrow("not_found");
    expect((await readBatch(director, batch)).teachers).toMatchObject([
      { personId: teacher.membershipId, when: "before", startsOn: today() },
    ]);
    await expect(endPlace(director, "teacher", place!.id)).rejects.toThrow(
      /already ended/,
    );
    // The same teacher can come back, as a new line in the history.
    await put("teacher", batch, teacher);
    expect((await readBatch(director, batch)).teachers).toHaveLength(2);
  });

  it("a student may be in several batches, but not twice in one at the same time", async () => {
    const who = await add(["student"]);
    const [one, two] = [await newBatch("B one"), await newBatch("A two")];
    await put("student", one, who);
    await put("student", two, who);
    expect((await listOwnBatches(who)).map((b) => b.name)).toEqual([
      "A two",
      "B one",
    ]);
    await expect(put("student", one, who)).rejects.toThrow(/already in that/);
    const both = await Promise.allSettled([
      put("student", await newBatch(), who),
      ...[1, 2, 3].map(() => put("student", two, who)),
    ]);
    expect(both.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("two requests at the same moment add a student once", async () => {
    const [who, batch] = [await add(["student"]), await newBatch()];
    const results = await Promise.allSettled(
      [1, 2, 3, 4].map(() => put("student", batch, who)),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await studentsOf(batch)).toHaveLength(1);
  });

  it("moving closes the old place and opens a new one on the same day", async () => {
    const who = await add(["student"]);
    const [from, to] = [await newBatch("From"), await newBatch("To")];
    const start = addDays(today(), -30);
    await put("student", from, who, start);
    const [place] = await studentsOf(from);
    await moveStudent(director, place!.id, to);
    expect(await studentsOf(from)).toMatchObject([
      { startsOn: start, lastDay: addDays(today(), -1), when: "before" },
    ]);
    const [moved] = await studentsOf(to);
    expect(moved).toMatchObject({ startsOn: today(), lastDay: null });
    expect((await listOwnBatches(who)).map((b) => b.id)).toEqual([to]);
    expect(await auditedActions(here.tenantId, moved!.id)).toEqual([
      "enrollment.moved",
    ]);
    // The ended place cannot be moved a second time.
    await expect(moveStudent(director, place!.id, to)).rejects.toThrow(/ended/);
  });

  it("a refused move changes nothing", async () => {
    const who = await add(["student"]);
    const [from, to] = [await newBatch(), await newBatch()];
    await put("student", from, who);
    await put("student", to, who);
    const [place] = await studentsOf(from);
    await expect(moveStudent(director, place!.id, to)).rejects.toThrow(
      /already in that/,
    );
    await expect(moveStudent(director, place!.id, from)).rejects.toThrow(
      /already in this/,
    );
    await archiveBatch(director, to, true);
    await expect(moveStudent(director, place!.id, to)).rejects.toThrow(
      /archived/,
    );
    expect(await studentsOf(from)).toMatchObject([{ when: "now" }]);
  });

  it("dates can be corrected, but not to overlap", async () => {
    const [who, batch] = [await add(["student"]), await newBatch()];
    await put("student", batch, who, "2026-01-01", "2026-01-31");
    await put("student", batch, who, "2026-03-01");
    const [first] = await studentsOf(batch);
    const change = (startsOn: string, lastDay: string) =>
      changePlaceDates(director, "student", first!.id, { startsOn, lastDay });
    await expect(change("2026-01-01", "2026-03-01")).rejects.toThrow(/already/);
    await expect(change("2026-01-01", "")).rejects.toThrow(/already/);
    await expect(change("2026-02-01", "2026-01-01")).rejects.toThrow();
    await change("2026-01-01", "2026-02-28");
    expect((await readPlace(director, "student", first!.id)).lastDay).toBe(
      "2026-02-28",
    );
  });

  it("only takes people with the right role and access", async () => {
    const batch = await newBatch();
    await expect(put("teacher", batch, student)).rejects.toThrow(
      /Choose a teacher/,
    );
    await expect(put("student", batch, teacher)).rejects.toThrow(
      /Choose a student/,
    );
    const gone = await add(["student"]);
    await removeAccess(director, gone.membershipId);
    await expect(put("student", batch, gone)).rejects.toThrow(/Choose/);
    await expect(
      put("student", batch, {
        ...student,
        membershipId: elsewhere.membershipId,
      }),
    ).rejects.toThrow(/Choose/);
    expect(await studentsOf(batch)).toEqual([]);
  });

  it("someone whose access is removed is no longer shown to the teacher", async () => {
    const [who, batch] = [await add(["student"]), await newBatch()];
    await put("teacher", batch, teacher);
    await put("student", batch, who);
    expect((await readTaughtBatch(teacher, batch)).students).toHaveLength(1);
    await removeAccess(director, who.membershipId);
    expect((await readTaughtBatch(teacher, batch)).students).toEqual([]);
    expect(await studentsOf(batch)).toMatchObject([{ personRemoved: true }]);
  });

  it("an archived batch disappears for teacher and student, and returns when restored", async () => {
    const [who, batch] = [await add(["student"]), await newBatch()];
    await put("teacher", batch, teacher);
    await put("student", batch, who);
    await archiveBatch(director, batch, true);
    await expect(readTaughtBatch(teacher, batch)).rejects.toThrow("not_found");
    expect(await listOwnBatches(who)).toEqual([]);
    await archiveBatch(director, batch, false);
    expect((await readTaughtBatch(teacher, batch)).students).toHaveLength(1);
    expect(await listOwnBatches(who)).toHaveLength(1);
  });
});

describe("what others may do", () => {
  it("a teacher gets names from their own batches, and nothing else about anyone", async () => {
    const batch = await newBatch("Mine");
    const other = await newBatch("Not mine");
    await put("teacher", batch, teacher);
    await put("student", batch, student);
    await put("student", other, student);
    expect(await readTaughtBatch(teacher, batch)).toEqual({
      id: batch,
      name: "Mine",
      courseName: "Course",
      teachers: ["Teacher One"],
      students: [{ id: student.membershipId, name: "Student One" }],
    });
    for (const id of [other, elsewhere.batchId, randomUUID(), "1"])
      await expect(readTaughtBatch(teacher, id), id).rejects.toThrow(
        "not_found",
      );
  });

  it("a student gets the names of their batch and teachers, and no other student", async () => {
    const [me, other] = [
      await add(["student"], "Me"),
      await add(["student"], "Another Student"),
    ];
    const batch = await newBatch("Together");
    await put("teacher", batch, teacher);
    await put("student", batch, me);
    await put("student", batch, other);
    expect(await listOwnBatches(me)).toEqual([
      {
        id: batch,
        name: "Together",
        courseName: "Course",
        teachers: ["Teacher One"],
      },
    ]);
    await expect(readTaughtBatch(me, batch)).rejects.toThrow("not_found");
  });

  it("teachers and students are refused every Director service", async () => {
    const batch = await newBatch();
    await put("student", batch, student);
    const [place] = await studentsOf(batch);
    const input = { courseId, name: "X", startsOn: "", endsOn: "" };
    const dates = { startsOn: today(), lastDay: "" };
    for (const who of [teacher, student]) {
      for (const work of [
        () => listCoursesAndBatches(who),
        () => listPlacesNow(who, "student"),
        () => placesOfPerson(who, student.membershipId),
        () => readPlace(who, "student", place!.id),
        () => createCourse(who, { name: "X" }),
        () => changeCourse(who, courseId, { name: "X" }),
        () => archiveCourse(who, courseId, true),
        () => createBatch(who, input),
        () => changeBatch(who, batch, input),
        () => archiveBatch(who, batch, true),
        () =>
          addPlaces(who, "teacher", {
            batchId: batch,
            personIds: [who.membershipId],
            ...dates,
          }),
        () => changePlaceDates(who, "student", place!.id, dates),
        () => endPlace(who, "student", place!.id),
        () => moveStudent(who, place!.id, batch),
      ])
        await expect(work()).rejects.toThrow("forbidden");
      await expect(readBatch(who, batch)).rejects.toThrow("not_found");
      await expect(readCourse(who, courseId)).rejects.toThrow("not_found");
    }
    await expect(listTaughtBatches(student)).rejects.toThrow("forbidden");
    await expect(listOwnBatches(teacher)).rejects.toThrow("forbidden");
  });

  it("a Director cannot reach another institute's batch", async () => {
    const own = await newBatch();
    await put("student", own, await add(["student"]));
    const [place] = await studentsOf(own);
    const id = elsewhere.batchId;
    const input = { courseId, name: "X", startsOn: "", endsOn: "" };
    for (const work of [
      () => readBatch(director, id),
      () => changeBatch(director, id, input),
      () => archiveBatch(director, id, true),
      () => put("student", id, student),
      () => moveStudent(director, place!.id, id),
    ])
      await expect(work()).rejects.toThrow("not_found");
  });
});

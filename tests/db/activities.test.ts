import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDatabase } from "@/db";
import { addDays } from "@/lib/dates";
import { today } from "@/lib/today";
import type { Access } from "@/modules/access";
import {
  archiveActivity,
  changeActivity,
  createActivity,
  deleteActivity,
  listActivities,
  readActivity,
  savePeople,
  setActivityStatus,
  updateList,
  type ActivityInput,
} from "@/modules/activities";
import {
  addPlaces,
  archiveBatch,
  createBatch,
  createCourse,
  endPlace,
  listTaughtBatches,
  moveStudent,
  readBatch,
} from "@/modules/batches";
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
let otherTeacher: Access;
let one: Access;
let two: Access;
let batchId: string;

const add = (roles: Parameters<typeof addMember>[1], name?: string) =>
  addMember(here.tenantId, roles, name);
const input = (over: Partial<ActivityInput> = {}): ActivityInput => ({
  title: "Phones in class",
  type: "Debate",
  heldOn: today(),
  instructions: "",
  mode: "individual",
  criteria: "",
  maxMark: "10",
  ...over,
});
const put = (
  kind: "teacher" | "student",
  batch: string,
  who: Access[],
  startsOn = today(),
) =>
  addPlaces(director, kind, {
    batchId: batch,
    personIds: who.map((person) => person.membershipId),
    startsOn,
    lastDay: "",
  });
async function newBatch(teachers: Access[], students: Access[]) {
  const courseId = await createCourse(director, { name: "Course" });
  const id = await createBatch(director, {
    courseId,
    name: "Batch",
    startsOn: "",
    endsOn: "",
  });
  if (teachers.length > 0) await put("teacher", id, teachers);
  if (students.length > 0) await put("student", id, students);
  return id;
}
const names = async (id: string, as = teacher) =>
  (await readActivity(as, id)).people.map((person) => person.name);
const start = (id: string) => setActivityStatus(teacher, id, "in_progress");
const placeOf = async (batch: string, who: Access) =>
  (await readBatch(director, batch)).students.find(
    (place) => place.personId === who.membershipId,
  )!.id;

beforeAll(async () => {
  [here, elsewhere] = [await createInstitute(), await createInstitute()];
  director = await add(["director"]);
  teacher = await add(["teacher"], "Teacher One");
  otherTeacher = await add(["teacher"], "Teacher Two");
  one = await add(["student"], "Student One");
  two = await add(["student"], "Student Two");
  batchId = await newBatch([teacher], [one, two]);
});
afterAll(() => getDatabase().close());

describe("an activity", () => {
  it("is made in the teacher's own words, with the students of the batch on its list", async () => {
    const id = await createActivity(
      teacher,
      batchId,
      input({
        title: "  Tell a story ",
        type: "Story with five random words",
        instructions: "Two minutes",
        criteria: "Fluency\n\n fluency \r\nExpression",
      }),
    );
    expect(await readActivity(teacher, id)).toMatchObject({
      title: "Tell a story",
      type: "Story with five random words",
      criteria: ["Fluency", "Expression"],
      maxMark: 10,
      status: "draft",
      listIsOld: { toAdd: 0, toRemove: 0 },
    });
    expect(await names(id)).toEqual(["Student One", "Student Two"]);
    expect(await auditedActions(here.tenantId, id)).toEqual([
      "activity.created",
    ]);
    expect(
      (await listActivities(teacher)).find((a) => a.id === id),
    ).toMatchObject({ people: 2, targets: [{ expected: true }, {}] });
  });

  it("explains what is missing or wrong", async () => {
    const problems = (over: Partial<ActivityInput>) =>
      createActivity(teacher, batchId, input(over)).catch((error) => [
        error.issues[0].path[0],
        error.issues[0].message,
      ]);
    expect(await problems({ title: " " })).toEqual(["title", "Enter a title."]);
    expect((await problems({ type: "" }))[0]).toBe("type");
    expect((await problems({ heldOn: "" }))[0]).toBe("heldOn");
    expect((await problems({ heldOn: "0026-12-01" }))[0]).toBe("heldOn");
    for (const maxMark of ["0", "7.5", "101", "ten"])
      expect((await problems({ maxMark }))[0], maxMark).toBe("maxMark");
    expect(
      (await problems({ criteria: "x\n".repeat(1) + "y".repeat(41) }))[0],
    ).toBe("criteria");
  });

  it("may have no marks", async () => {
    const id = await createActivity(teacher, batchId, input({ maxMark: "" }));
    expect((await readActivity(teacher, id)).maxMark).toBeNull();
  });

  it("moves through its statuses in order, and starts only on its day", async () => {
    const id = await createActivity(
      teacher,
      batchId,
      input({ heldOn: addDays(today(), 1) }),
    );
    await expect(start(id)).rejects.toThrow("Its day has not come yet");
    await changeActivity(teacher, id, input());
    await expect(setActivityStatus(teacher, id, "completed")).rejects.toThrow(
      "not possible",
    );
    for (const status of [
      "ready",
      "draft",
      "in_progress",
      "completed",
      "in_progress",
    ] as const)
      await setActivityStatus(teacher, id, status);
    await expect(setActivityStatus(teacher, id, "draft")).rejects.toThrow(
      "not possible",
    );
    // Its day cannot move into the future once it was held.
    await expect(
      changeActivity(teacher, id, input({ heldOn: addDays(today(), 2) })),
    ).rejects.toMatchObject({ field: "heldOn" });
  });

  it("cannot start without anyone on the list", async () => {
    const empty = await newBatch([teacher], []);
    const id = await createActivity(teacher, empty, input());
    await expect(start(id)).rejects.toThrow("Nobody was in the batch");
  });

  it("is archived and restored, and while archived nothing in it changes", async () => {
    const id = await createActivity(teacher, batchId, input());
    await archiveActivity(teacher, id, true);
    expect((await readActivity(teacher, id)).archived).toBe(true);
    for (const change of [
      () => changeActivity(teacher, id, input({ title: "New" })),
      () => start(id),
      () => updateList(teacher, id),
      () => savePeople(teacher, id, { groups: [], people: [] }),
    ])
      await expect(change()).rejects.toThrow("archived");
    await archiveActivity(teacher, id, false);
    await start(id);
  });

  it("without notes can be deleted, and the log still says so", async () => {
    const id = await createActivity(teacher, batchId, input({ mode: "group" }));
    await savePeople(teacher, id, {
      groups: [{ key: "a", name: "A" }],
      people: [],
    });
    await deleteActivity(teacher, id);
    await expect(readActivity(teacher, id)).rejects.toThrow("not_found");
    expect((await auditedActions(here.tenantId, id)).at(-1)).toBe(
      "activity.deleted",
    );
  });
});

describe("the list of people", () => {
  it("comes from the batch on the activity's day", async () => {
    const late = await add(["student"], "Late");
    const batch = await newBatch([teacher], [one]);
    await put("student", batch, [late], addDays(today(), 5));
    const now = await createActivity(teacher, batch, input());
    const later = await createActivity(
      teacher,
      batch,
      input({ heldOn: addDays(today(), 5) }),
    );
    expect(await names(now)).toEqual(["Student One"]);
    expect(await names(later)).toEqual(["Late", "Student One"]);
    // A new date draws the list again.
    await changeActivity(teacher, later, input({ heldOn: today() }));
    expect(await names(later)).toEqual(["Student One"]);
  });

  it("says when the batch has changed, and follows it before the start", async () => {
    const leaver = await add(["student"], "Leaver");
    const joiner = await add(["student"], "Joiner");
    const batch = await newBatch([teacher], [leaver, one]);
    const id = await createActivity(teacher, batch, input());
    await endPlace(director, "student", await placeOf(batch, leaver));
    await put("student", batch, [joiner]);
    expect((await readActivity(teacher, id)).listIsOld).toEqual({
      toAdd: 1,
      toRemove: 1,
    });
    await updateList(teacher, id);
    expect(await names(id)).toEqual(["Joiner", "Student One"]);
    expect((await auditedActions(here.tenantId, id)).at(-1)).toBe(
      "activity.people_changed",
    );
  });

  it("keeps a student who is moved away after the activity was held, even on the same day", async () => {
    const leaver = await add(["student"], "Leaver");
    const joiner = await add(["student"], "Joiner");
    const batch = await newBatch([teacher], [leaver]);
    const id = await createActivity(teacher, batch, input());
    await start(id);
    await moveStudent(
      director,
      await placeOf(batch, leaver),
      await newBatch([], []),
    );
    await put("student", batch, [joiner]);
    expect((await readActivity(teacher, id)).listIsOld).toEqual({
      toAdd: 1,
      toRemove: 0,
    });
    await updateList(teacher, id);
    expect(await names(id)).toEqual(["Joiner", "Leaver"]);
  });

  it("does not take in someone whose access has ended", async () => {
    const gone = await add(["student"], "Gone");
    const batch = await newBatch([teacher], [gone, one]);
    await removeAccess(director, gone.membershipId);
    const id = await createActivity(teacher, batch, input());
    expect(await names(id)).toEqual(["Student One"]);
  });
});

describe("groups", () => {
  async function grouped() {
    const id = await createActivity(teacher, batchId, input({ mode: "group" }));
    const people = (await readActivity(teacher, id)).people;
    const save = (
      groups: { key: string; name: string }[],
      set: [string | null, boolean, boolean][],
    ) =>
      savePeople(teacher, id, {
        groups,
        people: set.map(([group, presenter, absent], i) => ({
          id: people[i]!.id,
          group,
          presenter,
          absent,
        })),
      });
    return { id, people, save };
  }

  it("hold students, one or more presenters and absences", async () => {
    const { id, save } = await grouped();
    await save(
      [
        { key: "new", name: "Group A" },
        { key: "new-2", name: "Group B" },
      ],
      [
        ["new", true, false],
        ["new", true, false],
      ],
    );
    let activity = await readActivity(teacher, id);
    expect(activity.groups.map((group) => group.name)).toEqual([
      "Group A",
      "Group B",
    ]);
    expect(activity.people.map((p) => [p.groupId, p.presenter])).toEqual([
      [activity.groups[0]!.id, true],
      [activity.groups[0]!.id, true],
    ]);
    // Group A goes; whoever was in it stays on the list.
    const b = activity.groups[1]!.id;
    await save(
      [{ key: b, name: "Group B2" }],
      [
        [b, true, true],
        [null, false, false],
      ],
    );
    activity = await readActivity(teacher, id);
    expect(activity.groups).toMatchObject([{ id: b, name: "Group B2" }]);
    expect(
      activity.people.map((p) => [p.groupId, p.presenter, p.absent]),
    ).toEqual([
      // Nobody presents while absent.
      [b, false, true],
      [null, false, false],
    ]);
  });

  it("cannot hold a person or a group of another activity", async () => {
    const mine = await grouped();
    const other = await grouped();
    await other.save([{ key: "x", name: "Theirs" }], []);
    const theirs = (await readActivity(teacher, other.id)).groups[0]!.id;
    const person = { presenter: false, absent: true };
    await expect(
      savePeople(teacher, mine.id, {
        groups: [],
        people: [{ ...person, id: other.people[0]!.id, group: null }],
      }),
    ).rejects.toThrow("not_found");
    await expect(
      savePeople(teacher, mine.id, {
        groups: [],
        people: [{ ...person, id: mine.people[0]!.id, group: theirs }],
      }),
    ).rejects.toThrow("not_found");
    // Even past the service, the database refuses a group of another activity.
    const error = await getDatabase()
      .withTenant(here.tenantId, ({ tx }) =>
        tx.execute(
          `update activity_participants set group_id = '${theirs}' where id = '${mine.people[0]!.id}'`,
        ),
      )
      .catch((e: Error) => e.cause);
    expect(error).toMatchObject({
      constraint: "activity_participants_group_fk",
    });
  });

  it("need different names, and go when the activity becomes individual", async () => {
    const { id, save } = await grouped();
    await expect(
      save(
        [
          { key: "a", name: "Group A" },
          { key: "b", name: "group a" },
        ],
        [],
      ),
    ).rejects.toMatchObject({ field: "groups" });
    await save([{ key: "a", name: "A" }], [["a", true, false]]);
    await changeActivity(teacher, id, input({ mode: "individual" }));
    const activity = await readActivity(teacher, id);
    expect(activity.groups).toEqual([]);
    expect(activity.people[0]).toMatchObject({
      groupId: null,
      presenter: false,
    });
    await expect(
      savePeople(teacher, id, {
        groups: [{ key: "a", name: "A" }],
        people: [],
      }),
    ).rejects.toThrow("no groups");
  });
});

describe("who may do it", () => {
  it("nobody but a teacher of the batch can read or change an activity", async () => {
    const id = await createActivity(teacher, batchId, input());
    const stranger = await addMember(elsewhere.tenantId, ["teacher"]);
    for (const who of [otherTeacher, stranger, director, one])
      for (const [name, attempt] of Object.entries({
        read: () => readActivity(who, id),
        create: () => createActivity(who, batchId, input()),
        change: () => changeActivity(who, id, input({ title: "Changed" })),
        status: () => setActivityStatus(who, id, "ready"),
        people: () => savePeople(who, id, { groups: [], people: [] }),
        list: () => updateList(who, id),
        archive: () => archiveActivity(who, id, true),
        delete: () => deleteActivity(who, id),
      }))
        await expect(attempt(), name).rejects.toThrow(/not_found|forbidden/);
    expect(await readActivity(teacher, id)).toMatchObject({
      title: "Phones in class",
      status: "draft",
      archived: false,
    });
    expect(await listActivities(otherTeacher)).toEqual([]);
    await expect(listActivities(one)).rejects.toThrow("forbidden");
    for (const wrong of [randomUUID(), "1", elsewhere.activityId])
      await expect(readActivity(teacher, wrong)).rejects.toThrow("not_found");
  });

  it("a second teacher of the batch shares it, and both lose it when their time or the batch ends", async () => {
    const helper = await add(["teacher"], "Helper");
    const batch = await newBatch([teacher, helper], [one]);
    const id = await createActivity(teacher, batch, input());
    expect(await names(id, helper)).toEqual(["Student One"]);
    const place = (await readBatch(director, batch)).teachers.find(
      (t) => t.personId === helper.membershipId,
    )!;
    await endPlace(director, "teacher", place.id);
    await expect(readActivity(helper, id)).rejects.toThrow("not_found");
    expect(await listTaughtBatches(helper)).toEqual([]);
    await archiveBatch(director, batch, true);
    await expect(readActivity(teacher, id)).rejects.toThrow("not_found");
  });
});

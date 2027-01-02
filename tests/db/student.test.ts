import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDatabase } from "@/db";
import { auditLogs } from "@/db/schema";
import { today } from "@/lib/today";
import type { Access } from "@/modules/access";
import {
  archiveActivity,
  readActivity,
  savePeople,
  setActivityStatus,
} from "@/modules/activities";
import { mockProvider } from "@/modules/ai/mock";
import {
  archiveBatch,
  changeStudentView,
  endPlace,
  readBatch,
  type StudentViewInput,
} from "@/modules/batches";
import { draftWithAi, previewForAi } from "@/modules/evaluations/ai-draft";
import {
  approveAndShare,
  readEvaluation,
  rejectDraft,
  saveFeedbackDraft,
  type FeedbackInput,
} from "@/modules/evaluations/feedback";
import {
  readProgress,
  readStudentHistory,
} from "@/modules/evaluations/history";
import { correctNote } from "@/modules/evaluations/notes";
import {
  listOwnFeedback,
  readOwnFeedback,
} from "@/modules/evaluations/student";
import { createClass, NOTE, WORDS, type Class } from "./class";
import { addMember, createInstitute, type Institute } from "./world";

let here: Institute;
let elsewhere: Institute;
let group: Class;
let teacher: Access;
let asha: Access;
let bala: Access;
let chitra: Access;
beforeAll(async () => {
  [here, elsewhere] = [await createInstitute(), await createInstitute()];
});
/** A new class each time, because a student's list shows everything they have. */
const fresh = async () => {
  group = await createClass(here.tenantId);
  teacher = group.teacher;
  [asha, bala, chitra] = group.students as [Access, Access, Access];
};
afterAll(() => getDatabase().close());

const words = (over: Partial<FeedbackInput> = {}): FeedbackInput => ({
  ...WORDS,
  reason: "",
  basedOn: null,
  seen: 0,
  ...over,
});
const share = (id: string, over?: Partial<FeedbackInput>) =>
  approveAndShare(teacher, id, words(over));

/** What the Director chooses for the batch. Left out means the choice a new batch has. */
const view = (over: Partial<StudentViewInput> = {}, who = group.director) =>
  changeStudentView(who, group.batchId, {
    showMarks: "no",
    groupFeedback: "both",
    ...over,
  });

describe("a student", () => {
  beforeAll(fresh);

  it("sees nothing until it is shared, and then only the shared words", async () => {
    const activityId = await group.start();
    const id = await group.note(activityId, "Asha Sample", NOTE, 7);
    await saveFeedbackDraft(teacher, id, words({ didWell: "Secret draft" }));
    expect(await listOwnFeedback(asha)).toEqual([]);
    await expect(readOwnFeedback(asha, id)).rejects.toThrow("not_found");
    const [draft] = (await readEvaluation(teacher, id)).feedback;
    await rejectDraft(teacher, id, draft!.id);
    expect(await listOwnFeedback(asha)).toEqual([]);

    const settings = {
      provider: mockProvider,
      inputPrice: 0,
      outputPrice: 0,
      monthlyBudget: 1,
      under18: false,
    };
    const { text } = await previewForAi(teacher, id, settings);
    await draftWithAi(teacher, id, { text, hidden: [] }, settings);
    expect(await listOwnFeedback(asha)).toEqual([]);
    await share(id, { seen: 2 });
    const [seen, ...rest] = await listOwnFeedback(asha);
    expect(rest).toEqual([]);
    expect(seen).toEqual({
      ...WORDS,
      id,
      activityId,
      title: "Phones in class",
      type: "Debate",
      heldOn: today(),
      group: null,
      aiHelped: false,
      approvedBy: "Teacher One",
      sharedAt: expect.any(Date) as Date,
      corrected: false,
      // The Director did not switch marks on.
      mark: null,
    });
    // Not the note, a draft, a removed point or a quote, wherever one looks in the answer.
    const everything = JSON.stringify(await readOwnFeedback(asha, id));
    expect(everything).not.toMatch(
      /Secret|expression|eye contact|quote|"7"|:7/,
    );
  });

  it("sees the newest shared version, that it was corrected, but not why", async () => {
    const id = await group.note(await group.start(), "Bala Sample");
    await share(id);
    await saveFeedbackDraft(
      teacher,
      id,
      words({ seen: 1, workOn: "Not yet", reason: "Mixed up two students" }),
    );
    expect((await readOwnFeedback(bala, id)).feedback).toMatchObject({
      workOn: WORDS.workOn,
      corrected: false,
    });
    await share(id, { seen: 2, workOn: "Verbs.", reason: "Private reason" });
    const { feedback } = await readOwnFeedback(bala, id);
    expect(feedback).toMatchObject({ workOn: "Verbs.", corrected: true });
    expect(JSON.stringify(feedback)).not.toMatch(/reason|Mixed/i);
  });

  it("sees a mark only where the Director switched it on, and the one the feedback was written from", async () => {
    const activityId = await group.start("individual");
    const id = await group.note(activityId, "Chitra Sample", NOTE, 6);
    await share(id);
    const markOf = async () =>
      (await readOwnFeedback(chitra, id)).feedback.mark;
    // Off in a new batch. Switched on, it counts at once for what is shared already.
    expect(await markOf()).toBeNull();
    await view({ showMarks: "yes" });
    expect(await markOf()).toEqual({ given: 6, outOf: 10 });
    // A corrected mark waits for the teacher to share again.
    await correctNote(
      teacher,
      await group.about(activityId, "Chitra Sample"),
      { note: NOTE, tags: [], mark: 9 },
      { base: 1, reason: "Wrong sheet" },
    );
    expect(await markOf()).toEqual({ given: 6, outOf: 10 });
    await share(id, { seen: 1, didWell: "Better.", reason: "Mark" });
    expect(await markOf()).toEqual({ given: 9, outOf: 10 });
    await view();
    expect(await markOf()).toBeNull();
  });

  it("sees the corrected mark when the teacher approves words that were written before the correction", async () => {
    await view({ showMarks: "yes" });
    const activityId = await group.start("individual");
    const id = await group.note(activityId, "Chitra Sample", NOTE, 6);
    const markOf = async () =>
      (await readOwnFeedback(chitra, id)).feedback.mark;
    const correct = async (mark: number, base: number) =>
      correctNote(
        teacher,
        await group.about(activityId, "Chitra Sample"),
        { note: NOTE, tags: [], mark },
        { base, reason: "Wrong sheet" },
      );
    await saveFeedbackDraft(teacher, id, words());
    await correct(9, 1);
    const [draft] = (await readEvaluation(teacher, id)).feedback;
    await share(id, { basedOn: draft!.id, seen: 1 });
    expect(await markOf()).toEqual({ given: 9, outOf: 10 });

    // The same words fit the next correction too, and can be shared with it.
    await correct(8, 2);
    const shared = (await readEvaluation(teacher, id)).feedback.at(-1)!;
    await share(id, {
      basedOn: shared.id,
      seen: shared.version,
      reason: "Mark",
    });
    expect(await markOf()).toEqual({ given: 8, outOf: 10 });
  });

  it("keeps what was shared after leaving the batch and after everything is archived", async () => {
    const before = await listOwnFeedback(asha);
    const activityId = before[0]!.activityId;
    await archiveActivity(teacher, activityId, true);
    const place = (
      await readBatch(group.director, group.batchId)
    ).students.find((s) => s.personId === asha.membershipId)!;
    await endPlace(group.director, "student", place.id);
    await archiveBatch(group.director, group.batchId, true);
    expect(await listOwnFeedback(asha)).toEqual(before);
  });
});

describe("a group", () => {
  beforeAll(fresh);

  it("note is shown to its members as the group's, never as one member's, and to nobody else", async () => {
    const activityId = await group.start("group");
    const groupId = await group.note(activityId, "Group A", "Good teamwork");
    const ownId = await group.note(activityId, "Asha Sample", "Clear opening");
    await share(groupId, { didWell: "Good teamwork." });
    await share(ownId, { didWell: "Your opening was clear." });
    const seenBy = async (who: Access) =>
      (await listOwnFeedback(who))
        .map((one) => [one.group, one.didWell])
        .sort((a, b) => Number(!!a[0]) - Number(!!b[0]));
    expect(await seenBy(asha)).toEqual([
      [null, "Your opening was clear."],
      ["Group A", "Good teamwork."],
    ]);
    expect(await seenBy(bala)).toEqual([["Group A", "Good teamwork."]]);
    expect(await seenBy(chitra)).toEqual([]);
    // Knowing the address does not help.
    await expect(readOwnFeedback(bala, ownId)).rejects.toThrow("not_found");
    for (const id of [groupId, ownId])
      await expect(readOwnFeedback(chitra, id)).rejects.toThrow("not_found");
    expect((await readOwnFeedback(asha, groupId)).other).toMatchObject([
      { id: ownId, group: null },
    ]);

    // The teacher's history keeps them apart too.
    const { entries } = await readStudentHistory(teacher, asha.membershipId);
    expect(entries[0]!.items.map((i) => [i.group, i.notes[0]!.note])).toEqual([
      [null, "Clear opening"],
      ["Group A", "Good teamwork"],
    ]);
    const balas = await readStudentHistory(teacher, bala.membershipId);
    expect(balas.entries[0]!.items).toHaveLength(1);
  });

  it("shows a member what the Director chose, and never another member's own feedback", async () => {
    await fresh();
    const activityId = await group.start("group");
    const groupId = await group.note(activityId, "Group A", "Good teamwork", 7);
    const ashas = await group.note(activityId, "Asha Sample", "Clear opening");
    const balas = await group.note(activityId, "Bala Sample", "Speak louder");
    const single = await group.note(await group.start(), "Asha Sample");
    for (const id of [groupId, ashas, balas, single]) await share(id);
    const seenBy = async (who: Access) =>
      (await listOwnFeedback(who)).map((one) => one.id).sort();
    for (const [groupFeedback, ashaSees, balaSees] of [
      ["both", [groupId, ashas, single], [groupId, balas]],
      // Feedback after an activity that was not a group's is always theirs.
      ["group", [groupId, single], [groupId]],
      ["own", [ashas, single], [balas]],
    ] as const) {
      await view({ groupFeedback, showMarks: "yes" });
      expect(await seenBy(asha), groupFeedback).toEqual([...ashaSees].sort());
      expect(await seenBy(bala), groupFeedback).toEqual([...balaSees].sort());
      expect(await seenBy(chitra), groupFeedback).toEqual([]);
      // Knowing the address does not help either.
      for (const [who, seen] of [
        [asha, ashaSees],
        [bala, balaSees],
        [chitra, []],
      ] as [Access, readonly string[]][])
        for (const id of [groupId, ashas, balas, single])
          if (!seen.includes(id))
            await expect(readOwnFeedback(who, id)).rejects.toThrow("not_found");
    }
  });

  it("only a Director of this institute changes what students see, and the log says what changed", async () => {
    await fresh();
    for (const who of [teacher, asha])
      await expect(view({ showMarks: "yes" }, who)).rejects.toThrow(
        "forbidden",
      );
    const foreign = await addMember(elsewhere.tenantId, ["director"]);
    await expect(view({ showMarks: "yes" }, foreign)).rejects.toThrow(
      "not_found",
    );
    await expect(
      view({ groupFeedback: "everyone" as "both" }),
    ).rejects.toThrow();
    expect(await readBatch(group.director, group.batchId)).toMatchObject({
      showMarks: false,
      groupFeedback: "both",
    });
    await view({ showMarks: "yes" });
    // Saving the same again is not a change.
    await view({ showMarks: "yes" });
    const entries = await getDatabase().withTenant(here.tenantId, ({ tx }) =>
      tx
        .select({ fields: auditLogs.changedFields })
        .from(auditLogs)
        .where(
          and(
            eq(auditLogs.resourceId, group.batchId),
            eq(auditLogs.action, "batch.changed"),
          ),
        ),
    );
    expect(entries).toEqual([{ fields: ["show_marks"] }]);
  });

  it("member who was absent does not get the group's feedback", async () => {
    const activityId = await group.start("group");
    const { people, groups } = await readActivity(teacher, activityId);
    const [a, b] = groups;
    await savePeople(teacher, activityId, {
      groups: groups.map(({ id: key, name }) => ({ key, name })),
      people: people.map((p) => ({
        id: p.id,
        group: p.name === "Chitra Sample" ? b!.id : a!.id,
        presenter: false,
        absent: p.name === "Bala Sample",
      })),
    });
    const id = await group.note(activityId, "Group A");
    await share(id);
    expect((await readOwnFeedback(asha, id)).feedback.group).toBe("Group A");
    await expect(readOwnFeedback(bala, id)).rejects.toThrow("not_found");
  });
});

describe("the others", () => {
  beforeAll(fresh);

  it("cannot read a student's feedback or history", async () => {
    const id = await group.note(await group.start(), "Asha Sample");
    await share(id);
    const otherTeacher = await group.add(["teacher"], "Other Teacher");
    const foreign = await addMember(elsewhere.tenantId, ["student"]);
    for (const who of [bala, foreign, teacher, group.director])
      await expect(readOwnFeedback(who, id)).rejects.toThrow("not_found");
    for (const who of [teacher, group.director])
      await expect(listOwnFeedback(who)).rejects.toThrow("forbidden");
    for (const who of [otherTeacher, asha, group.director, foreign])
      await expect(readStudentHistory(who, asha.membershipId)).rejects.toThrow(
        "not_found",
      );
    for (const wrong of [randomUUID(), "1", elsewhere.membershipId])
      await expect(readStudentHistory(teacher, wrong)).rejects.toThrow(
        "not_found",
      );
    for (const who of [teacher, asha])
      await expect(readProgress(who)).rejects.toThrow("forbidden");
  });

  it("the Director sees counts, one for each student or group, and no words", async () => {
    await fresh();
    const single = await group.start();
    await share(await group.note(single, "Asha Sample", "Secret note", 4));
    const debate = await group.start("group", { title: "Second debate" });
    await share(await group.note(debate, "Group A", "Secret note"));
    // Extra feedback for a member counts neither as done nor as missing.
    await share(await group.note(debate, "Chitra Sample", "Secret note"));
    await setActivityStatus(teacher, debate, "completed");
    const progress = await readProgress(group.director);
    // One of three students, and one of two groups.
    expect(progress.batches.get(group.batchId)).toEqual({
      shared: 2,
      total: 5,
    });
    expect(progress.waiting.filter((w) => w.id === debate)).toMatchObject([
      { title: "Second debate", waiting: 1 },
    ]);
    // Still running, so nothing is late yet.
    expect(progress.waiting.some((w) => w.id === single)).toBe(false);
    expect(
      progress.held.filter((h) => [single, debate].includes(h.id)),
    ).toHaveLength(2);
    expect(
      JSON.stringify({ ...progress, batches: [...progress.batches] }),
    ).not.toMatch(/Secret|content|Asha|Chitra/i);
  });
});

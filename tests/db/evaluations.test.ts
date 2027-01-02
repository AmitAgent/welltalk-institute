import { randomUUID } from "node:crypto";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDatabase } from "@/db";
import type { Access } from "@/modules/access";
import {
  archiveActivity,
  changeActivity,
  deleteActivity,
  readActivity,
  savePeople,
  setActivityStatus,
} from "@/modules/activities";
import { endPlace, readBatch } from "@/modules/batches";
import {
  approveAndShare,
  readEvaluation,
  rejectDraft,
  saveFeedbackDraft,
  type FeedbackInput,
} from "@/modules/evaluations/feedback";
import { correctNote, readNotes, saveNote } from "@/modules/evaluations/notes";
import { createClass, NOTE, WORDS, type Class } from "./class";
import {
  addMember,
  appUrl,
  auditedActions,
  connect,
  createInstitute,
  ownerUrl,
  type Institute,
} from "./world";

let here: Institute;
let elsewhere: Institute;
let group: Class;
let teacher: Access;
let app: Client;
let owner: Client;

beforeAll(async () => {
  [here, elsewhere] = [await createInstitute(), await createInstitute()];
  group = await createClass(here.tenantId);
  teacher = group.teacher;
  [app, owner] = [await connect(appUrl()), await connect(ownerUrl())];
  for (const client of [app, owner])
    await client.query("select set_config('app.tenant_id', $1, false)", [
      here.tenantId,
    ]);
});
afterAll(async () => {
  await Promise.all([app.end(), owner.end(), getDatabase().close()]);
});

const value = (
  note: string,
  mark: number | null = null,
  tags: string[] = [],
) => ({
  note,
  tags,
  mark,
});
const words = (over: Partial<FeedbackInput> = {}): FeedbackInput => ({
  ...WORDS,
  reason: "",
  basedOn: null,
  seen: 0,
  ...over,
});

describe("a note", () => {
  it("is kept while typing and becomes the original when saved", async () => {
    const about = await group.about(await group.start(), "Asha Sample");
    const typing = await saveNote(teacher, about, value("Content go "), {
      base: 0,
      finish: false,
    });
    expect(typing).toMatchObject({
      ok: true,
      saved: { revision: 1, version: 0, note: "Content go " },
    });
    // Someone opening the page elsewhere sees it.
    const seen = (await readNotes(teacher, about.activityId)).targets[0]!.saved;
    expect(seen).toMatchObject({ note: "Content go ", version: 0 });
    // Nothing is written in the log for every key press.
    expect(await auditedActions(here.tenantId, seen.evaluationId!)).toEqual([]);

    const saved = await saveNote(
      teacher,
      about,
      value("Content good ", 7, ["Grammar"]),
      { base: 1, finish: true },
    );
    expect(saved).toMatchObject({
      ok: true,
      saved: { version: 1, note: "Content good", mark: 7, tags: ["Grammar"] },
    });
    expect(await auditedActions(here.tenantId, seen.evaluationId!)).toEqual([
      "note.saved",
    ]);
  });

  it("written on two devices is never overwritten: both are shown", async () => {
    const about = await group.about(await group.start(), "Asha Sample");
    const draft = { base: 0, finish: false };
    await saveNote(teacher, about, value("From the phone"), draft);
    for (const finish of [false, true])
      expect(
        await saveNote(teacher, about, value("From the tablet"), {
          base: 0,
          finish,
        }),
      ).toMatchObject({ ok: false, theirs: { note: "From the phone" } });
    // The teacher chose the tablet's, having seen the phone's.
    const chosen = { base: 1, finish: true };
    await saveNote(teacher, about, value("From the tablet"), chosen);
    // The phone, still on its old note, cannot touch the original.
    expect(
      await saveNote(teacher, about, value("Late"), { base: 1, finish: true }),
    ).toMatchObject({
      ok: false,
      theirs: { note: "From the tablet", version: 1 },
    });
    // The same request twice, because the first answer was lost, is not a conflict.
    expect(
      await saveNote(teacher, about, value("From the tablet"), chosen),
    ).toMatchObject({ ok: true, saved: { version: 1, revision: 2 } });
  });

  it("is saved without a question when only the answer to the last key press was lost", async () => {
    const about = await group.about(await group.start(), "Asha Sample");
    await saveNote(teacher, about, value("Good"), { base: 0, finish: false });
    // The device never heard of revision 1, so it still sends 0.
    expect(
      await saveNote(teacher, about, value("Good"), { base: 0, finish: true }),
    ).toMatchObject({ ok: true, saved: { version: 1, note: "Good" } });
  });

  it("kept in a window of someone who has signed out is not saved in the name of the next person", async () => {
    const about = await group.about(await group.start(), "Asha Sample");
    expect(
      await saveNote(teacher, about, value("By another teacher"), {
        base: 0,
        finish: true,
        writer: group.director.membershipId,
      }),
    ).toEqual({ ok: false, signedOut: true });
    expect(
      (await readNotes(teacher, about.activityId)).targets[0]!.saved,
    ).toMatchObject({ evaluationId: null });
  });

  it("two devices saving at the same moment leave one original", async () => {
    const about = await group.about(await group.start(), "Asha Sample");
    const results = await Promise.all(
      ["One", "Two"].map((note) =>
        saveNote(teacher, about, value(note), { base: 0, finish: true }),
      ),
    );
    expect(results.map((r) => r.ok).sort()).toEqual([false, true]);
  });

  it("may be only a mark or only a word, but not nothing, and the mark fits the activity", async () => {
    const activityId = await group.start();
    const about = await group.about(activityId, "Asha Sample");
    const finish = { base: 0, finish: true };
    await expect(saveNote(teacher, about, value("  "), finish)).rejects.toThrow(
      "Write a note",
    );
    await expect(
      saveNote(teacher, about, value("", 11), finish),
    ).rejects.toThrow("highest mark is 10");
    for (const mark of [-1, 7.5])
      await expect(
        saveNote(teacher, about, value("", mark), finish),
      ).rejects.toThrow();
    expect(await saveNote(teacher, about, value("", 0), finish)).toMatchObject({
      ok: true,
    });
    const without = await group.start("individual", { maxMark: "" });
    await expect(
      saveNote(
        teacher,
        await group.about(without, "Asha Sample"),
        value("Good", 5),
        finish,
      ),
    ).rejects.toThrow("no marks");
  });

  it("is corrected with a reason, and every version stays", async () => {
    const activityId = await group.start();
    const about = await group.about(activityId, "Asha Sample");
    const id = await group.note(activityId, "Asha Sample", NOTE, 6);
    const correct = (note: string, reason: string, base: number, mark = 8) =>
      correctNote(teacher, about, value(note, mark), { base, reason });
    await expect(correct("Better", " ", 1)).rejects.toThrow("Say why");
    await expect(correct(NOTE, "Why", 1, 6)).rejects.toThrow("Nothing is");
    expect(await correct("Better", "Wrong student", 1)).toMatchObject({
      ok: true,
    });
    expect(await correct("Stale", "Other device", 1)).toMatchObject({
      ok: false,
      theirs: { note: "Better" },
    });
    const { notes } = await readEvaluation(teacher, id);
    expect(notes.map((n) => [n.version, n.note, n.mark, n.reason])).toEqual([
      [1, NOTE, 6, null],
      [2, "Better", 8, "Wrong student"],
    ]);
    expect(await auditedActions(here.tenantId, id)).toEqual([
      "note.saved",
      "note.corrected",
    ]);
  });

  it("is written only for someone who took part, once the activity has started", async () => {
    const activityId = await group.start();
    const about = await group.about(activityId, "Bala Sample");
    const people = (await readActivity(teacher, activityId)).people;
    const absent = (id: string) =>
      savePeople(teacher, activityId, {
        groups: [],
        people: [{ id, group: null, presenter: false, absent: true }],
      });
    await absent(about.targetId);
    const finish = { base: 0, finish: true };
    await expect(
      saveNote(teacher, about, value("Good"), finish),
    ).rejects.toThrow("not_found");
    // And the other way round: whoever has a note was there.
    await group.note(activityId, "Asha Sample");
    await expect(
      absent(people.find((p) => p.name === "Asha Sample")!.id),
    ).rejects.toThrow("has a note");
  });

  it("keeps its activity: no deleting, and the day, mode and highest mark stay", async () => {
    const activityId = await group.start();
    await group.note(activityId, "Asha Sample");
    await expect(deleteActivity(teacher, activityId)).rejects.toThrow(
      "Archive it instead",
    );
    const input = {
      title: "New title",
      type: "Debate",
      heldOn: (await readActivity(teacher, activityId)).heldOn,
      instructions: "",
      mode: "individual" as const,
      criteria: "",
      maxMark: "10",
    };
    await changeActivity(teacher, activityId, input);
    for (const over of [
      { maxMark: "20" },
      { mode: "group" as const },
      { heldOn: "2026-01-01" },
    ])
      await expect(
        changeActivity(teacher, activityId, { ...input, ...over }),
      ).rejects.toThrow("There are notes already");
    await archiveActivity(teacher, activityId, true);
    await expect(readNotes(teacher, activityId)).rejects.toThrow("not_found");
  });
});

describe("groups and their members", () => {
  it("have notes of their own that never mix", async () => {
    const activityId = await group.start("group");
    const groupNote = await group.note(
      activityId,
      "Group A",
      "Good teamwork",
      8,
    );
    const ownNote = await group.note(
      activityId,
      "Asha Sample",
      "Clear opening",
      6,
    );
    const { targets } = await readNotes(teacher, activityId);
    expect(
      targets.map((t) => [t.kind, t.name, t.detail, t.expected, t.saved.note]),
    ).toEqual([
      ["group", "Group A", "Asha Sample, Bala Sample", true, "Good teamwork"],
      ["person", "Asha Sample", "Group A, presenter", false, "Clear opening"],
      ["person", "Bala Sample", "Group A", false, ""],
      ["group", "Group B", "Chitra Sample", true, ""],
      ["person", "Chitra Sample", "Group B", false, ""],
    ]);
    expect((await readEvaluation(teacher, groupNote)).target.kind).toBe(
      "group",
    );
    expect((await readEvaluation(teacher, ownNote)).target.kind).toBe("person");
  });

  it("the database refuses a note about both, about neither, or about another activity's group", async () => {
    const activityId = await group.start("group");
    const other = await group.start("group");
    const { groups, people } = await readActivity(teacher, activityId);
    const theirs = (await readActivity(teacher, other)).groups[0]!.id;
    const insert = (participant: string | null, inGroup: string | null) =>
      app.query(
        "insert into evaluations (tenant_id, activity_id, participant_id, group_id) values ($1, $2, $3, $4)",
        [here.tenantId, activityId, participant, inGroup],
      );
    await expect(insert(people[0]!.id, groups[0]!.id)).rejects.toThrow(
      /one_subject_check/,
    );
    await expect(insert(null, null)).rejects.toThrow(/one_subject_check/);
    await expect(insert(null, theirs)).rejects.toThrow(/evaluations_group_fk/);
  });

  it("a group with a note stays, and shared feedback keeps its readers", async () => {
    const activityId = await group.start("group");
    const id = await group.note(activityId, "Group A");
    const { groups, people } = await readActivity(teacher, activityId);
    const [a, b] = groups;
    const save = (keep: typeof groups, person?: number) =>
      savePeople(teacher, activityId, {
        groups: keep.map(({ id: key, name }) => ({ key, name })),
        people:
          person === undefined
            ? []
            : [
                {
                  id: people[person]!.id,
                  group: b!.id,
                  presenter: false,
                  absent: false,
                },
              ],
      });
    await expect(save([b!])).rejects.toThrow("Group A has a note");
    // Before sharing, a mistake in the groups can still be put right.
    await save(groups, 1);
    await approveAndShare(teacher, id, words());
    await expect(save(groups, 0)).rejects.toThrow("is shared");
    // Nobody can be added to its readers either.
    await expect(
      savePeople(teacher, activityId, {
        groups: groups.map(({ id: key, name }) => ({ key, name })),
        people: [
          { id: people[1]!.id, group: a!.id, presenter: false, absent: false },
        ],
      }),
    ).rejects.toThrow("is shared");
  });
});

describe("feedback by hand", () => {
  it("is drafted, changed, approved and shared, with every version kept", async () => {
    const id = await group.note(await group.start(), "Asha Sample");
    await saveFeedbackDraft(teacher, id, words());
    await approveAndShare(
      teacher,
      id,
      words({ seen: 1, nextStep: "Read it aloud." }),
    );
    const { feedback, notes } = await readEvaluation(teacher, id);
    expect(
      feedback.map((v) => [v.version, v.status, v.nextStep, !!v.sharedAt]),
    ).toEqual([
      [1, "replaced", WORDS.nextStep, false],
      [2, "approved", "Read it aloud.", true],
    ]);
    expect(feedback[1]).toMatchObject({
      source: "teacher",
      aiHelped: false,
      noteId: notes[0]!.id,
    });
    expect(await auditedActions(here.tenantId, id)).toEqual([
      "note.saved",
      "feedback.drafted",
      "feedback.shared",
    ]);
  });

  it("approving a draft as it is uses that draft", async () => {
    const id = await group.note(await group.start(), "Asha Sample");
    await saveFeedbackDraft(teacher, id, words());
    const [draft] = (await readEvaluation(teacher, id)).feedback;
    await approveAndShare(teacher, id, words({ seen: 1, basedOn: draft!.id }));
    expect((await readEvaluation(teacher, id)).feedback).toMatchObject([
      { version: 1, status: "approved" },
    ]);
  });

  it("after sharing, changes only with a reason and as a new version", async () => {
    const id = await group.note(await group.start(), "Asha Sample");
    await approveAndShare(teacher, id, words());
    const change = { seen: 1, workOn: "Slow down." };
    await expect(
      approveAndShare(teacher, id, words(change)),
    ).rejects.toMatchObject({ field: "reason" });
    await approveAndShare(teacher, id, words({ ...change, reason: "Typo" }));
    const { feedback } = await readEvaluation(teacher, id);
    expect(feedback.map((v) => [v.workOn, v.reason, v.status])).toEqual([
      [WORDS.workOn, null, "approved"],
      ["Slow down.", "Typo", "approved"],
    ]);
    expect((await auditedActions(here.tenantId, id)).at(-1)).toBe(
      "feedback.corrected",
    );
  });

  it("refuses empty words, a stale page, and a draft decided on twice", async () => {
    const id = await group.note(await group.start(), "Asha Sample");
    await expect(
      approveAndShare(
        teacher,
        id,
        words({ didWell: " ", workOn: "", nextStep: "" }),
      ),
    ).rejects.toThrow("at least one");
    await saveFeedbackDraft(teacher, id, words());
    await expect(approveAndShare(teacher, id, words())).rejects.toThrow(
      "another device",
    );
    const [draft] = (await readEvaluation(teacher, id)).feedback;
    await rejectDraft(teacher, id, draft!.id);
    await expect(rejectDraft(teacher, id, draft!.id)).rejects.toThrow(
      "already decided",
    );
    expect((await readEvaluation(teacher, id)).feedback[0]).toMatchObject({
      status: "rejected",
      sharedAt: null,
    });
  });
});

describe("the database itself", () => {
  it("refuses to change or remove a note, a mark or a share, even for the owner", async () => {
    const id = await group.note(await group.start(), "Asha Sample", NOTE, 7);
    await approveAndShare(teacher, id, words());
    for (const statement of [
      `update evaluation_notes set note = 'x' where evaluation_id = '${id}'`,
      `update evaluation_notes set mark = 9 where evaluation_id = '${id}'`,
      `delete from evaluation_notes where evaluation_id = '${id}'`,
      `update feedback_versions set did_well = 'x' where evaluation_id = '${id}'`,
      `delete from feedback_versions where evaluation_id = '${id}'`,
      `delete from feedback_shares where evaluation_id = '${id}'`,
      `update evaluations set participant_id = null where id = '${id}'`,
    ])
      await expect(app.query(statement), statement).rejects.toThrow(
        /permission denied/,
      );
    for (const statement of [
      `update evaluation_notes set mark = 9 where evaluation_id = '${id}'`,
      `delete from evaluation_notes where evaluation_id = '${id}'`,
      `update feedback_versions set did_well = 'x' where evaluation_id = '${id}'`,
      `update feedback_versions set status = 'draft' where evaluation_id = '${id}'`,
      `delete from feedback_versions where evaluation_id = '${id}'`,
      `delete from feedback_shares where evaluation_id = '${id}'`,
    ])
      await expect(owner.query(statement), statement).rejects.toThrow(
        /append-only|never change/,
      );
  });

  it("refuses to share a draft or a rejected version", async () => {
    const id = await group.note(await group.start(), "Asha Sample");
    await saveFeedbackDraft(teacher, id, words());
    const [draft] = (await readEvaluation(teacher, id)).feedback;
    const share = (status: string) =>
      app.query(
        `insert into feedback_shares (tenant_id, evaluation_id, feedback_version_id, shared_by_membership_id, version_status)
         values ($1, $2, $3, $4, $5)`,
        [here.tenantId, id, draft!.id, teacher.membershipId, status],
      );
    await expect(share("approved")).rejects.toThrow(/approved_version_fk/);
    await expect(share("draft")).rejects.toThrow(/approved_check/);
    await rejectDraft(teacher, id, draft!.id);
    await expect(share("approved")).rejects.toThrow(/approved_version_fk/);
  });
});

it("nobody but a teacher of the batch can read or write notes and feedback", async () => {
  const activityId = await group.start();
  const about = await group.about(activityId, "Asha Sample");
  const id = await group.note(activityId, "Asha Sample");
  await saveFeedbackDraft(teacher, id, words());
  const [draft] = (await readEvaluation(teacher, id)).feedback;
  const refusedTo = async (who: Access) => {
    for (const [name, attempt] of Object.entries({
      notes: () => readNotes(who, activityId),
      save: () => saveNote(who, about, value("x"), { base: 1, finish: true }),
      correct: () =>
        correctNote(who, about, value("x"), { base: 1, reason: "x" }),
      read: () => readEvaluation(who, id),
      draft: () => saveFeedbackDraft(who, id, words({ seen: 1 })),
      share: () => approveAndShare(who, id, words({ seen: 1 })),
      reject: () => rejectDraft(who, id, draft!.id),
    }))
      await expect(attempt(), name).rejects.toThrow(/not_found|forbidden/);
  };
  // The Director too: original notes are for the teachers of the batch.
  for (const who of [
    group.director,
    group.students[0]!,
    await group.add(["teacher"], "Other Teacher"),
    await addMember(elsewhere.tenantId, ["teacher"]),
  ])
    await refusedTo(who);
  for (const wrong of [randomUUID(), "1", elsewhere.evaluationId])
    await expect(readEvaluation(teacher, wrong)).rejects.toThrow("not_found");

  // A helper sees it while they teach the batch, and not a moment longer.
  const helper = await group.add(["teacher"], "Helper");
  await group.put("teacher", [helper]);
  expect((await readEvaluation(helper, id)).notes).toHaveLength(1);
  const place = (await readBatch(group.director, group.batchId)).teachers.find(
    (t) => t.personId === helper.membershipId,
  )!;
  await endPlace(group.director, "teacher", place.id);
  await refusedTo(helper);
  await setActivityStatus(teacher, activityId, "completed");
  expect((await readEvaluation(teacher, id)).feedback[0]!.status).toBe("draft");
});

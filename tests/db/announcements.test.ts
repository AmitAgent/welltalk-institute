import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { getDatabase } from "@/db";
import { announcementVersions } from "@/db/schema";
import { addDays } from "@/lib/dates";
import { today } from "@/lib/today";
import type { Access } from "@/modules/access";
import {
  correctAnnouncement,
  listAnnouncements,
  listManaged,
  markAnnouncementOpened,
  previewAnnouncement,
  publishAnnouncement,
  readAnnouncement,
  readPlacesToWrite,
  takeDownAnnouncement,
  type NewAnnouncement,
} from "@/modules/announcements";
import { endPlace, listPlacesNow } from "@/modules/batches";
import { createClass, type Class } from "./class";
import { auditedActions, createInstitute } from "./world";

let group: Class;
let other: Class;
let elsewhere: Class;
let tenantId: string;
beforeAll(async () => {
  ({ tenantId } = await createInstitute());
  group = await createClass(tenantId);
  other = await createClass(tenantId);
  elsewhere = await createClass((await createInstitute()).tenantId);
});

const words = (over: Partial<NewAnnouncement> = {}): NewAnnouncement => ({
  to: group.batchId,
  title: "Bring a newspaper",
  text: "We read headlines on Friday.\n<b>Please</b> come on time.",
  lastDay: "",
  ...over,
});
async function publish(who: Access, over: Partial<NewAnnouncement> = {}) {
  const id = randomUUID();
  await publishAnnouncement(who, id, words(over));
  return id;
}
const sees = async (who: Access, id: string) =>
  (await listAnnouncements(who)).some((one) => one.id === id);
const leave = async (from: Class, kind: "student" | "teacher", who: Access) => {
  const place = (await listPlacesNow(from.director, kind)).find(
    (one) => one.personId === who.membershipId,
  )!;
  await endPlace(from.director, kind, place.id);
};
const NOT_FOUND = "not_found";

describe("who may write", () => {
  it("a teacher writes to their own batch and nowhere else", async () => {
    expect(await readPlacesToWrite(group.teacher)).toMatchObject({
      everyone: false,
      batches: [{ id: group.batchId }],
    });
    for (const to of [other.batchId, elsewhere.batchId]) {
      await expect(publish(group.teacher, { to })).rejects.toThrow(NOT_FOUND);
      await expect(
        previewAnnouncement(group.teacher, words({ to })),
      ).rejects.toThrow(NOT_FOUND);
    }
    await expect(publish(group.teacher, { to: "everyone" })).rejects.toThrow(
      "forbidden",
    );
    await publish(group.teacher);
  });

  it("a Director writes to every batch and to everyone, but not in another institute", async () => {
    await publish(group.director);
    await publish(group.director, { to: "everyone" });
    await expect(
      publish(group.director, { to: elsewhere.batchId }),
    ).rejects.toThrow(NOT_FOUND);
  });

  it("a student writes nothing, corrects nothing and takes nothing down", async () => {
    const id = await publish(group.teacher);
    const [asha] = group.students;
    for (const attempt of [
      () => publish(asha!),
      () => previewAnnouncement(asha!, words()),
      () => correctAnnouncement(asha!, id, { ...words(), seen: 1 }),
      () => takeDownAnnouncement(asha!, id),
      () => listManaged(asha!),
      () => readPlacesToWrite(asha!),
    ])
      await expect(attempt()).rejects.toThrow("forbidden");
  });

  it("a teacher cannot change what the Director or another teacher wrote", async () => {
    for (const id of [
      await publish(group.director),
      await publish(other.teacher, { to: other.batchId }),
    ]) {
      await expect(takeDownAnnouncement(group.teacher, id)).rejects.toThrow(
        NOT_FOUND,
      );
      await expect(
        correctAnnouncement(group.teacher, id, { ...words(), seen: 1 }),
      ).rejects.toThrow(NOT_FOUND);
    }
  });
});

describe("who sees it", () => {
  it("only the batch it is for, or everyone at this institute", async () => {
    const [asha] = group.students;
    const [stranger] = other.students;
    const batch = await publish(group.teacher);
    const all = await publish(group.director, { to: "everyone" });
    expect([await sees(asha!, batch), await sees(asha!, all)]).toEqual([
      true,
      true,
    ]);
    expect([await sees(stranger!, batch), await sees(stranger!, all)]).toEqual([
      false,
      true,
    ]);
    expect(await sees(other.teacher, all)).toBe(true);
    await expect(readAnnouncement(stranger!, batch)).rejects.toThrow(NOT_FOUND);
    await expect(readAnnouncement(other.teacher, batch)).rejects.toThrow(
      NOT_FOUND,
    );
    for (const who of [
      elsewhere.students[0]!,
      elsewhere.teacher,
      elsewhere.director,
    ])
      for (const id of [batch, all]) {
        expect(await sees(who, id)).toBe(false);
        await expect(readAnnouncement(who, id)).rejects.toThrow(NOT_FOUND);
      }
    // The reader gets the words as they were typed, and nothing about the others.
    const { own, managed } = await readAnnouncement(asha!, batch);
    expect(own).toMatchObject({ text: words().text, by: "Teacher One" });
    expect(managed).toBeNull();
  });

  it("a former student and a former teacher see it no more", async () => {
    const own = await createClass(tenantId);
    const id = await publish(own.teacher, { to: own.batchId });
    const student = own.students[0]!;
    expect(await sees(student, id)).toBe(true);
    await leave(own, "student", student);
    expect(await sees(student, id)).toBe(false);
    await expect(readAnnouncement(student, id)).rejects.toThrow(NOT_FOUND);
    await leave(own, "teacher", own.teacher);
    await expect(readAnnouncement(own.teacher, id)).rejects.toThrow(NOT_FOUND);
    await expect(takeDownAnnouncement(own.teacher, id)).rejects.toThrow(
      NOT_FOUND,
    );
  });

  it("not after its last day, and not after it is taken down", async () => {
    const [asha] = group.students;
    await expect(
      publish(group.teacher, { lastDay: addDays(today(), -1) }),
    ).rejects.toThrow("This day has passed.");
    const id = await publish(group.teacher, { lastDay: today() });
    expect(await sees(asha!, id)).toBe(true);
    // As if yesterday had been the last day. The app itself cannot change words that are there.
    await expect(
      getDatabase().withTenant(tenantId, ({ tx }) =>
        tx
          .update(announcementVersions)
          .set({ lastDay: addDays(today(), -1) })
          .where(eq(announcementVersions.announcementId, id)),
      ),
    ).rejects.toThrow();
    await takeDownAnnouncement(group.teacher, id);
    await takeDownAnnouncement(group.teacher, id);
    expect(await sees(asha!, id)).toBe(false);
    await expect(readAnnouncement(asha!, id)).rejects.toThrow(NOT_FOUND);
    await expect(
      correctAnnouncement(group.teacher, id, { ...words(), seen: 1 }),
    ).rejects.toThrow("It was taken down");
    expect(await auditedActions(tenantId, id)).toEqual([
      "announcement.published",
      "announcement.taken_down",
    ]);
  });
});

describe("publishing", () => {
  it("the preview says who will see it and saves nothing", async () => {
    const before = (await listManaged(group.director)).length;
    expect(await previewAnnouncement(group.teacher, words())).toMatchObject({
      batchName: "Morning Batch",
      audience: { students: 3, teachers: 0, others: 0 },
    });
    expect(
      (await previewAnnouncement(group.director, words())).audience,
    ).toEqual({ students: 3, teachers: 1, others: 0 });
    expect(await listManaged(group.director)).toHaveLength(before);
  });

  it("a second press publishes nothing new, and never hides changed words", async () => {
    const id = randomUUID();
    await publishAnnouncement(group.teacher, id, words());
    await publishAnnouncement(group.teacher, id, words());
    const { managed } = await readAnnouncement(group.teacher, id);
    expect(managed!.versions).toHaveLength(1);
    await expect(
      publishAnnouncement(group.teacher, id, words({ title: "Changed" })),
    ).rejects.toThrow("Your first press had arrived");
    // Someone else's id tells nothing.
    await expect(
      publishAnnouncement(other.teacher, id, words({ to: other.batchId })),
    ).rejects.toThrow(NOT_FOUND);
    await expect(
      publishAnnouncement(
        elsewhere.teacher,
        id,
        words({ to: elsewhere.batchId }),
      ),
    ).rejects.toThrow(NOT_FOUND);
  });

  it("a correction keeps the earlier words, and is new to its readers again", async () => {
    const [asha, bala] = group.students;
    const id = await publish(group.teacher);
    const opened = async () => {
      const { managed } = await readAnnouncement(group.teacher, id);
      return [managed!.opened, managed!.audience];
    };
    const open = async (who: Access) =>
      markAnnouncementOpened(
        who,
        (await readAnnouncement(who, id)).own!.versionId,
      );
    const first = (await readAnnouncement(asha!, id)).own!;
    await open(asha!);
    await open(asha!);
    await open(bala!);
    // Someone it is not for cannot count as a reader.
    await markAnnouncementOpened(other.students[0]!, first.versionId);
    expect(await opened()).toEqual([2, 3]);
    expect(JSON.stringify(await listManaged(group.teacher))).not.toContain(
      asha!.membershipId,
    );
    const change = { ...words({ title: "Bring two newspapers" }), seen: 1 };
    await correctAnnouncement(group.teacher, id, change);
    // Pressed twice: still one correction.
    await correctAnnouncement(group.teacher, id, change);
    await expect(
      correctAnnouncement(group.teacher, id, { ...words(), seen: 1 }),
    ).rejects.toThrow("Someone corrected it meanwhile");
    expect(await opened()).toEqual([0, 3]);
    const { managed } = await readAnnouncement(group.director, id);
    expect(managed!.versions.map((one) => one.title)).toEqual([
      "Bring a newspaper",
      "Bring two newspapers",
    ]);
    const { own } = await readAnnouncement(asha!, id);
    expect(own).toMatchObject({ title: "Bring two newspapers", opened: false });
    expect(own!.correctedAt).not.toBeNull();
    expect(JSON.stringify(own)).not.toContain("Bring a newspaper");
  });
});

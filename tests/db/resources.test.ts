import { randomUUID } from "node:crypto";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { getDatabase } from "@/db";
import { fileLink, isFileLink, LINK_MINUTES } from "@/modules/files/links";
import { folderStore } from "@/modules/files/store";
import {
  addPdf,
  approveVersion,
  archiveResource,
  changeResource,
  createResource,
  describeLesson,
  discardDraft,
  listResources,
  publish,
  readResource,
  removeSection,
  saveSection,
  startNewVersion,
  stateOf,
  unpublish,
  type SectionInput,
} from "@/modules/resources";
import {
  checkFile,
  listMaterial,
  readFileOf,
  readMaterial,
} from "@/modules/resources/student";
import { LESSON_PAGES, pdfWith } from "../pdf";
import { createClass, type Class } from "./class";
import { auditedActions, createInstitute } from "./world";

// Reading a real PDF is slow while the build and the browser tests use the same machine.
vi.setConfig({ testTimeout: 30_000 });

const tenantId = process.env.INSTITUTE_ID!;
let group: Class;
let other: Class;
let pdf: Uint8Array;

beforeAll(async () => {
  await createInstitute(undefined, tenantId);
  group = await createClass(tenantId);
  other = await createClass(tenantId);
  pdf = await pdfWith(LESSON_PAGES);
});

const DETAILS = { title: "Polite requests", level: "Beginners" };
const create = (description = "Asking politely with could.") =>
  createResource(group.teacher, group.batchId, { ...DETAILS, description });
const section = (over: Partial<SectionInput> = {}): SectionInput => ({
  key: null,
  rev: 0,
  kind: "vocabulary",
  title: "Words",
  items: [{ text: "borrow", more: "take and give back" }],
  ...over,
});
const draftOf = async (id: string) =>
  (await readResource(group.teacher, id)).versions.find(
    (version) => version.status === "draft",
  );
const approve = async (id: string) =>
  approveVersion(group.teacher, id, stateOf((await draftOf(id))!.sections));
async function published(withFile = false) {
  const id = await create();
  if (withFile)
    await addPdf(group.teacher, id, { name: "Lesson.pdf", bytes: pdf });
  await saveSection(group.teacher, id, section());
  await approve(id);
  await publish(group.teacher, id, { withFile });
  return id;
}
const NOT_FOUND = "not_found";

describe("from a lesson to what students see", () => {
  it("draft, approve, publish, new version, take away", async () => {
    const [asha] = group.students;
    const id = await create();
    await expect(readMaterial(asha!, id)).rejects.toThrow(NOT_FOUND);
    await saveSection(group.teacher, id, section());
    await expect(
      publish(group.teacher, id, { withFile: false }),
    ).rejects.toThrow("Approve it first.");
    await approve(id);
    // Approved is still not published.
    await expect(readMaterial(asha!, id)).rejects.toThrow(NOT_FOUND);
    await publish(group.teacher, id, { withFile: false });
    const seen = await readMaterial(asha!, id);
    expect(seen).toMatchObject({
      title: DETAILS.title,
      version: 1,
      by: "Teacher One",
      batchName: "Morning Batch",
      aiHelped: false,
      fileId: null,
      sections: [
        {
          title: "Words",
          items: [{ text: "borrow", more: "take and give back" }],
        },
      ],
    });
    expect((await listMaterial(asha!)).map((one) => one.id)).toContain(id);

    await expect(saveSection(group.teacher, id, section())).rejects.toThrow(
      /Start a new version/,
    );
    await startNewVersion(group.teacher, id);
    const draft = (await draftOf(id))!;
    await saveSection(
      group.teacher,
      id,
      section({
        key: draft.sections[0]!.key,
        rev: draft.sections[0]!.rev,
        items: [{ text: "lend", more: "" }],
      }),
    );
    // Students keep version 1 until version 2 is approved and published.
    expect(await readMaterial(asha!, id)).toEqual(seen);
    await approve(id);
    expect(await readMaterial(asha!, id)).toEqual(seen);
    await publish(group.teacher, id, { withFile: false });
    expect(await readMaterial(asha!, id)).toMatchObject({
      version: 2,
      sections: [{ items: [{ text: "lend" }] }],
    });
    // Both versions are kept as they were.
    expect(
      (await readResource(group.teacher, id)).versions.map(
        (version) => version.sections[0]!.items[0]!.text,
      ),
    ).toEqual(["borrow", "lend"]);

    await unpublish(group.teacher, id);
    await expect(readMaterial(asha!, id)).rejects.toThrow(NOT_FOUND);
    expect(await auditedActions(tenantId, id)).toEqual([
      "resource.created",
      "resource.drafted",
      "resource.approved",
      "resource.published",
      "resource.drafted",
      "resource.approved",
      "resource.published",
      "resource.unpublished",
    ]);
  });

  it("a student gets no sources, places or removed items", async () => {
    const id = await published(true);
    const text = JSON.stringify(await readMaterial(group.students[0]!, id));
    for (const never of ["place", "removed", "pages", "fileKey", "quote"])
      expect(text).not.toContain(never);
    expect(text).not.toContain("Asking politely with could.");
  });

  it("archiving takes it away from students, and nothing changes until it is restored", async () => {
    const id = await published();
    await archiveResource(group.teacher, id, true);
    await expect(readMaterial(group.students[0]!, id)).rejects.toThrow(
      NOT_FOUND,
    );
    await expect(startNewVersion(group.teacher, id)).rejects.toThrow(
      /archived/,
    );
    await archiveResource(group.teacher, id, false);
    // Restoring does not publish it again by itself.
    await expect(readMaterial(group.students[0]!, id)).rejects.toThrow(
      NOT_FOUND,
    );
  });
});

describe("two people and old pages", () => {
  it("changing one section leaves the others, and an old page never overwrites", async () => {
    const id = await create();
    const first = await saveSection(group.teacher, id, section());
    await saveSection(
      group.teacher,
      id,
      section({ kind: "grammar", title: "Rules" }),
    );
    const before = (await draftOf(id))!.sections[1];
    const change = section({ key: first, rev: 1, title: "New words" });
    await saveSection(group.teacher, id, change);
    await expect(saveSection(group.teacher, id, change)).rejects.toThrow(
      /changed this section meanwhile/,
    );
    await expect(removeSection(group.teacher, id, first, 1)).rejects.toThrow(
      /meanwhile/,
    );
    const { sections } = (await draftOf(id))!;
    expect(sections[0]).toMatchObject({ title: "New words", rev: 2 });
    expect(sections[1]).toEqual(before);
    await removeSection(group.teacher, id, first, 2);
    expect((await draftOf(id))!.sections).toEqual([before]);
  });

  it("approves only what the teacher saw, and never an empty page", async () => {
    const id = await create();
    await saveSection(group.teacher, id, section({ items: [] }));
    await expect(approve(id)).rejects.toThrow("Write something first.");
    const seen = stateOf((await draftOf(id))!.sections);
    await saveSection(group.teacher, id, section());
    await expect(approveVersion(group.teacher, id, seen)).rejects.toThrow(
      /meanwhile/,
    );
    await approve(id);
    expect(
      (await readResource(group.teacher, id)).versions[0]!.sections,
    ).toHaveLength(1);
  });

  it("the page cannot say that an item came from AI or from a place", async () => {
    const id = await create();
    await saveSection(group.teacher, id, {
      ...section(),
      items: [
        {
          text: "x",
          more: "",
          by: "ai",
          place: { sourceId: randomUUID(), page: 9, quote: "x" },
        } as never,
      ],
    });
    expect((await draftOf(id))!.sections[0]!.items[0]).toMatchObject({
      by: "teacher",
      place: null,
    });
  });

  it("a discarded draft stays in the history", async () => {
    const id = await create();
    await saveSection(group.teacher, id, section());
    await discardDraft(group.teacher, id);
    expect((await readResource(group.teacher, id)).versions).toMatchObject([
      { status: "discarded", sections: [{ title: "Words" }] },
    ]);
  });
});

describe("who may do what", () => {
  it("another teacher, a student and the Director get nothing of the teacher's side", async () => {
    const id = await published(true);
    const { sources } = await readResource(group.teacher, id);
    const fileId = sources.find((source) => source.kind === "pdf")!.id;
    for (const [who, answer] of [
      [other.teacher, NOT_FOUND],
      [group.students[0]!, "forbidden"],
      [group.director, "forbidden"],
    ] as const) {
      await expect(readResource(who, id)).rejects.toThrow(NOT_FOUND);
      for (const work of [
        () => changeResource(who, id, DETAILS),
        () => describeLesson(who, id, "x"),
        () => addPdf(who, id, { name: "x.pdf", bytes: pdf }),
        () => saveSection(who, id, section()),
        () => removeSection(who, id, randomUUID(), 1),
        () => approveVersion(who, id, ""),
        () => startNewVersion(who, id),
        () => discardDraft(who, id),
        () => publish(who, id, { withFile: false }),
        () => unpublish(who, id),
        () => archiveResource(who, id, true),
      ])
        await expect(work(), String(work)).rejects.toThrow(answer);
    }
    await expect(
      createResource(other.teacher, group.batchId, {
        ...DETAILS,
        description: "",
      }),
    ).rejects.toThrow(NOT_FOUND);
    expect(await listResources(other.teacher)).toEqual([]);
    for (const who of [other.teacher, other.students[0]!, group.director])
      await expect(checkFile(who, fileId)).rejects.toThrow(NOT_FOUND);
  });

  it("students see only published material of the batches they are in today", async () => {
    const id = await published();
    await expect(readMaterial(other.students[0]!, id)).rejects.toThrow(
      NOT_FOUND,
    );
    expect(await listMaterial(other.students[0]!)).toEqual([]);
    await expect(readMaterial(group.teacher, id)).rejects.toThrow(NOT_FOUND);
    await expect(readMaterial(group.students[0]!, "x")).rejects.toThrow(
      NOT_FOUND,
    );
  });
});

describe("the PDF", () => {
  it("keeps the text of each page, says when there is none, and cleans the name", async () => {
    const id = await create("");
    expect(
      await addPdf(group.teacher, id, {
        name: "C:\\papers\\..\\Lesson <1>.PDF",
        bytes: await pdfWith([LESSON_PAGES[0]!, null]),
      }),
    ).toEqual({ pages: 2, withoutText: 1 });
    expect((await readResource(group.teacher, id)).sources).toMatchObject([
      {
        kind: "pdf",
        fileName: "Lesson 1.pdf",
        pages: [expect.stringContaining("Polite requests"), ""],
        addedBy: "Teacher One",
      },
    ]);
  });

  it("a refused file leaves nothing behind", async () => {
    const id = await create();
    const stored = () =>
      readdir(join(process.env.FILES_FOLDER!, tenantId)).catch(() => []);
    const before = await stored();
    await expect(
      addPdf(group.teacher, id, {
        name: "lesson.pdf",
        bytes: Buffer.from("not a pdf at all"),
      }),
    ).rejects.toThrow(/not a PDF/);
    expect(await stored()).toEqual(before);
    expect((await readResource(group.teacher, id)).sources).toHaveLength(1);
  });

  it("opens for a student only while the teacher shares it", async () => {
    const [asha] = group.students;
    const id = await published(true);
    const { fileId } = await readMaterial(asha!, id);
    const file = await readFileOf(asha!, fileId!);
    expect(file.name).toBe("Lesson.pdf");
    expect(Buffer.compare(file.bytes, pdf)).toBe(0);
    // Published again without the PDF: the old address is of no use.
    await publish(group.teacher, id, { withFile: false });
    expect((await readMaterial(asha!, id)).fileId).toBeNull();
    await expect(readFileOf(asha!, fileId!)).rejects.toThrow(NOT_FOUND);
    await readFileOf(group.teacher, fileId!);
    await publish(group.teacher, id, { withFile: true });
    await readFileOf(asha!, fileId!);
    await unpublish(group.teacher, id);
    await expect(readFileOf(asha!, fileId!)).rejects.toThrow(NOT_FOUND);
  });

  it("an address works for one person, one file and a few minutes", () => {
    const [asha, bala] = group.students;
    const [file, now] = [randomUUID(), Date.now()];
    const link = new URL(fileLink(asha!, file, now), "http://localhost");
    const query = link.searchParams;
    const late = now + LINK_MINUTES * 60_000;
    expect(isFileLink(asha!, file, query, late - 1)).toBe(true);
    expect(isFileLink(asha!, file, query, late)).toBe(false);
    expect(isFileLink(bala!, file, query, now)).toBe(false);
    expect(isFileLink(asha!, randomUUID(), query, now)).toBe(false);
    query.set("until", String(late + 60_000));
    expect(isFileLink(asha!, file, query, now)).toBe(false);
    expect(isFileLink(asha!, file, new URLSearchParams(), now)).toBe(false);
  });

  it("the store takes only names it made itself", async () => {
    const store = folderStore(process.env.FILES_FOLDER!);
    for (const key of ["../secret", "/etc/passwd", `${tenantId}/../x`, ""])
      await expect((async () => store.get(key))(), key).rejects.toThrow(
        "Not a file key.",
      );
  });
});

describe("the database itself", () => {
  const run = (statement: ReturnType<typeof sql>) =>
    getDatabase()
      .withTenant(tenantId, ({ tx }) => tx.execute(statement))
      .then(
        () => "allowed",
        ({ cause }: { cause: { code: string; constraint?: string } }) =>
          `${cause.code} ${cause.constraint ?? ""}`,
      );

  it("never changes an approved version, its status or a source", async () => {
    const id = await published();
    expect(
      await run(
        sql`update resource_versions set sections = '[]' where resource_id = ${id}`,
      ),
    ).toMatch(/^P0001/);
    expect(
      await run(
        sql`update resource_sources set pages = '[]' where resource_id = ${id}`,
      ),
    ).toMatch(/^42501/);
    expect(
      await run(sql`delete from resource_versions where resource_id = ${id}`),
    ).toMatch(/^42501/);
  });

  it("refuses to publish a draft", async () => {
    const id = await create();
    await saveSection(group.teacher, id, section());
    const { id: versionId } = (await draftOf(id))!;
    expect(
      await run(sql`insert into resource_publications
        (tenant_id, resource_id, version_id, published_by_membership_id)
        values (${tenantId}, ${id}, ${versionId}, ${group.teacher.membershipId})`),
    ).toMatch(/resource_publications_version_fk/);
  });
});

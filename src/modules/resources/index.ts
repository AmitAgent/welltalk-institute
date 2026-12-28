import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  learningResources,
  resourcePublications,
  resourceSources,
  resourceVersions,
  SECTION_KINDS,
  type ResourceSection,
} from "@/db/schema";
import { InputError } from "@/lib/input-error";
import {
  AccessError,
  can,
  requirePermission,
  type Access,
} from "@/modules/access";
import { taughtBatches } from "@/modules/activities/records";
import { hasText, readPdf } from "@/modules/files/pdf-text";
import { getFileStore, newFileKey } from "@/modules/files/store";
import {
  loadPublications,
  loadResources,
  loadSources,
  loadVersions,
  lockOpenResource,
  recordResource,
  requireOwnResource,
  type Resource,
  type Source,
  type Version,
} from "./records";

export type { Resource, Source, Version } from "./records";
export type { ResourceItem, ResourceSection, SectionKind } from "@/db/schema";

export const MAX_SECTIONS = 20;
const MAX_ITEMS = 30;

export type ResourceSummary = Resource & {
  hasDraft: boolean;
  publishedVersion: number | null;
};

/** Everything for the batches this teacher has today, newest first. */
export async function listResources(
  access: Access,
): Promise<ResourceSummary[]> {
  requirePermission(access, "resources.manage");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const found = await loadResources(scope, {
      batchIds: [...(await taughtBatches(scope, access)).keys()],
    });
    const published = await loadPublications(
      scope,
      found.map((resource) => resource.id),
    );
    const drafts = await scope.tx
      .select({ resourceId: resourceVersions.resourceId })
      .from(resourceVersions)
      .where(
        and(
          eq(resourceVersions.tenantId, scope.tenantId),
          eq(resourceVersions.status, "draft"),
        ),
      );
    return found.map((resource) => ({
      ...resource,
      hasDraft: drafts.some((draft) => draft.resourceId === resource.id),
      publishedVersion:
        published.find((p) => p.resourceId === resource.id)?.version ?? null,
    }));
  });
}

export type Publication = {
  versionId: string;
  version: number;
  fileSourceId: string | null;
  publishedAt: Date;
  publishedBy: string;
};
export type FullResource = Resource & {
  sources: Source[];
  versions: Version[];
  published: Publication | null;
};

export async function readResource(
  access: Access,
  id: string,
): Promise<FullResource> {
  if (!can(access, "resources.manage")) throw new AccessError("not_found");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const resource = await requireOwnResource(scope, access, id);
    const [published] = await loadPublications(scope, [id]);
    return {
      ...resource,
      sources: await loadSources(scope, id),
      versions: await loadVersions(scope, id),
      published: published
        ? {
            versionId: published.versionId,
            version: published.version,
            fileSourceId: published.fileSourceId,
            publishedAt: published.publishedAt,
            publishedBy: published.publishedBy,
          }
        : null,
    };
  });
}

const detailsSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Enter a title.")
    .max(120, "Use at most 120 characters."),
  level: z
    .string()
    .trim()
    .max(60, "Use at most 60 characters.")
    .transform((text) => text || null),
});
const description = z
  .string()
  .trim()
  .max(10_000, "Use at most 10,000 characters.");
export type ResourceInput = z.input<typeof detailsSchema> & {
  description: string;
};

const addSource = (
  { tenantId, tx }: TenantScope,
  access: Access,
  resourceId: string,
  source: Pick<typeof resourceSources.$inferInsert, "kind" | "pages"> &
    Partial<typeof resourceSources.$inferInsert>,
) =>
  tx.insert(resourceSources).values({
    ...source,
    tenantId,
    resourceId,
    addedByMembershipId: access.membershipId,
  });

export async function createResource(
  access: Access,
  batchId: string,
  { description: text, ...input }: ResourceInput,
) {
  requirePermission(access, "resources.manage");
  const values = z
    .object({ ...detailsSchema.shape, description })
    .parse({ ...input, description: text });
  if (!z.uuid().safeParse(batchId).success)
    throw new InputError("batchId", "Choose a batch.");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    if (!(await taughtBatches(scope, access)).has(batchId))
      throw new AccessError("not_found");
    const [row] = await scope.tx
      .insert(learningResources)
      .values({
        tenantId: scope.tenantId,
        batchId,
        title: values.title,
        level: values.level,
        createdByMembershipId: access.membershipId,
      })
      .returning({ id: learningResources.id });
    const id = row!.id;
    if (values.description)
      await addSource(scope, access, id, {
        kind: "description",
        pages: [values.description],
      });
    await recordResource(scope, access, "created", id);
    return id;
  });
}

const updateResource = (
  { tenantId, tx }: TenantScope,
  id: string,
  values: Partial<typeof learningResources.$inferInsert>,
) =>
  tx
    .update(learningResources)
    .set(values)
    .where(
      and(
        eq(learningResources.tenantId, tenantId),
        eq(learningResources.id, id),
      ),
    );

export async function changeResource(
  access: Access,
  id: string,
  input: z.input<typeof detailsSchema>,
) {
  requirePermission(access, "resources.manage");
  const values = detailsSchema.parse(input);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const old = await lockOpenResource(scope, access, id);
    const changed = (["title", "level"] as const).filter(
      (field) => old[field] !== values[field],
    );
    if (changed.length === 0) return;
    await updateResource(scope, id, values);
    await recordResource(scope, access, "changed", id, changed);
  });
}

export async function describeLesson(access: Access, id: string, text: string) {
  requirePermission(access, "resources.manage");
  const page = description.min(1, "Describe the lesson.").parse(text);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    await lockOpenResource(scope, access, id);
    const last = (await loadSources(scope, id)).findLast(
      (source) => source.kind === "description",
    );
    if (last?.pages[0] === page) return;
    await addSource(scope, access, id, { kind: "description", pages: [page] });
    await recordResource(scope, access, "source_added", id);
  });
}

/** Without a path, and short. It is shown, and used when the file is saved again. */
const cleanFileName = (name: string) => {
  const last = name
    .normalize("NFC")
    .split(/[\\/]/)
    .at(-1)!
    .replace(/[^\p{L}\p{M}\p{N} ._()-]/gu, "")
    .replace(/\.pdf$/i, "")
    .trim();
  return `${[...last].slice(0, 100).join("") || "Lesson"}.pdf`;
};

/** Checks the file itself, reads its text and keeps both. Returns how many pages have no text. */
export async function addPdf(
  access: Access,
  id: string,
  file: { name: string; bytes: Uint8Array },
): Promise<{ pages: number; withoutText: number }> {
  requirePermission(access, "resources.manage");
  // Before the slow work, so nobody can make the server read files for nothing.
  await getDatabase().withTenant(access.tenantId, (scope) =>
    lockOpenResource(scope, access, id),
  );
  const pages = await readPdf(file.bytes);
  const store = getFileStore();
  const fileKey = newFileKey(access.tenantId);
  await store.put(fileKey, file.bytes);
  try {
    await getDatabase().withTenant(access.tenantId, async (scope) => {
      await lockOpenResource(scope, access, id);
      await addSource(scope, access, id, {
        kind: "pdf",
        pages,
        fileName: cleanFileName(file.name),
        fileKey,
        fileSize: file.bytes.length,
      });
      await recordResource(scope, access, "source_added", id);
    });
  } catch (error) {
    await store.remove(fileKey);
    throw error;
  }
  return {
    pages: pages.length,
    withoutText: pages.filter((page) => !hasText(page)).length,
  };
}

const sectionSchema = z.object({
  /** Null for a new section. */
  key: z.uuid().nullable(),
  kind: z.enum(SECTION_KINDS, "Choose one."),
  title: z
    .string()
    .trim()
    .min(1, "Enter a heading.")
    .max(120, "Use at most 120 characters."),
  /** The state the teacher was looking at. */
  rev: z.number().int().min(0),
  items: z
    .array(
      z.object({
        id: z.string().max(40).nullish(),
        text: z.string().trim().max(1000, "Use at most 1000 characters."),
        more: z.string().trim().max(2000, "Use at most 2000 characters."),
      }),
    )
    .max(MAX_ITEMS, `Use at most ${MAX_ITEMS}.`)
    .transform((items) => items.filter((item) => item.text || item.more)),
});
export type SectionInput = z.input<typeof sectionSchema>;

export const CHANGED_MEANWHILE =
  "Someone changed this section meanwhile. Copy your words, then open the page again.";

/** The open draft. The first save starts one, but never beside an approved version: that is a choice of its own. */
export async function openDraft(
  scope: TenantScope,
  access: Access,
  id: string,
): Promise<Version> {
  const versions = await loadVersions(scope, id);
  const draft = versions.find((version) => version.status === "draft");
  if (draft) return draft;
  if (versions.some((version) => version.status === "approved"))
    throw new InputError(
      "form",
      "This version is approved, so it stays as it is. Start a new version first.",
    );
  return insertVersion(scope, access, id, versions, []);
}

async function insertVersion(
  scope: TenantScope,
  access: Access,
  id: string,
  versions: Version[],
  sections: ResourceSection[],
): Promise<Version> {
  await scope.tx.insert(resourceVersions).values({
    tenantId: scope.tenantId,
    resourceId: id,
    version: (versions.at(-1)?.version ?? 0) + 1,
    sections,
    writtenByMembershipId: access.membershipId,
  });
  await recordResource(scope, access, "drafted", id);
  return (await loadVersions(scope, id)).at(-1)!;
}

export const updateVersion = (
  { tenantId, tx }: TenantScope,
  versionId: string,
  values: Partial<typeof resourceVersions.$inferInsert>,
) =>
  tx
    .update(resourceVersions)
    .set(values)
    .where(
      and(
        eq(resourceVersions.tenantId, tenantId),
        eq(resourceVersions.id, versionId),
      ),
    );

/** Saves one section and leaves the others alone. Where an AI item came from is kept by the server, not sent by the page. */
export async function saveSection(
  access: Access,
  id: string,
  input: SectionInput,
): Promise<string> {
  requirePermission(access, "resources.manage");
  const { key, kind, title, rev, items } = sectionSchema.parse(input);
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    await lockOpenResource(scope, access, id);
    const draft = await openDraft(scope, access, id);
    const old = draft.sections.find((section) => section.key === key);
    if (key ? old?.rev !== rev : rev !== 0)
      throw new InputError("form", CHANGED_MEANWHILE);
    if (!old && draft.sections.length >= MAX_SECTIONS)
      throw new InputError("form", `Use at most ${MAX_SECTIONS} sections.`);
    const section: ResourceSection = {
      key: key ?? randomUUID(),
      kind: old?.kind ?? kind,
      title,
      rev: rev + 1,
      items: items.map(({ id, text, more }) => {
        const known = id ? old?.items.find((item) => item.id === id) : null;
        return {
          id: known?.id ?? randomUUID(),
          text,
          more,
          by: known?.by ?? "teacher",
          place: known?.place ?? null,
        };
      }),
      removed: old?.removed ?? [],
      ai: old?.ai ?? null,
    };
    await updateVersion(scope, draft.id, {
      sections: old
        ? draft.sections.map((one) => (one.key === key ? section : one))
        : [...draft.sections, section],
    });
    return section.key;
  });
}

export async function removeSection(
  access: Access,
  id: string,
  key: string,
  rev: number,
) {
  requirePermission(access, "resources.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    await lockOpenResource(scope, access, id);
    const draft = await openDraft(scope, access, id);
    if (draft.sections.find((section) => section.key === key)?.rev !== rev)
      throw new InputError("form", CHANGED_MEANWHILE);
    await updateVersion(scope, draft.id, {
      sections: draft.sections.filter((section) => section.key !== key),
    });
  });
}

/** What a teacher saw when they approved: every section with its state. */
export const stateOf = (sections: ResourceSection[]) =>
  sections.map((section) => `${section.key}:${section.rev}`).join();

export async function approveVersion(access: Access, id: string, seen: string) {
  requirePermission(access, "resources.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    await lockOpenResource(scope, access, id);
    const draft = (await loadVersions(scope, id)).find(
      (version) => version.status === "draft",
    );
    if (!draft) throw new InputError("form", "There is nothing to approve.");
    if (stateOf(draft.sections) !== seen)
      throw new InputError(
        "form",
        "Someone changed this material meanwhile. Open the page again and check it.",
      );
    if (!draft.sections.some((section) => section.items.length > 0))
      throw new InputError("form", "Write something first.");
    await updateVersion(scope, draft.id, {
      status: "approved",
      // An empty section would be only a heading for students.
      sections: draft.sections.filter((section) => section.items.length > 0),
      decidedByMembershipId: access.membershipId,
      decidedAt: new Date(),
    });
    await recordResource(scope, access, "approved", id);
  });
}

/** A copy of the newest approved version, to change. Students keep the published one until the copy is published. */
export async function startNewVersion(access: Access, id: string) {
  requirePermission(access, "resources.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    await lockOpenResource(scope, access, id);
    const versions = await loadVersions(scope, id);
    if (versions.some((version) => version.status === "draft")) return;
    const last = versions.findLast((version) => version.status === "approved");
    await insertVersion(scope, access, id, versions, last?.sections ?? []);
  });
}

export async function discardDraft(access: Access, id: string) {
  requirePermission(access, "resources.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    await lockOpenResource(scope, access, id);
    const draft = (await loadVersions(scope, id)).find(
      (version) => version.status === "draft",
    );
    if (!draft) return;
    await updateVersion(scope, draft.id, {
      status: "discarded",
      decidedByMembershipId: access.membershipId,
      decidedAt: new Date(),
    });
    await recordResource(scope, access, "discarded", id);
  });
}

const endPublication = ({ tenantId, tx }: TenantScope, id: string) =>
  tx
    .update(resourcePublications)
    .set({ endedAt: new Date() })
    .where(
      and(
        eq(resourcePublications.tenantId, tenantId),
        eq(resourcePublications.resourceId, id),
        isNull(resourcePublications.endedAt),
      ),
    )
    .returning({ id: resourcePublications.id });

/** The newest approved version replaces what students see. The PDF goes with it only when the teacher says so. */
export async function publish(
  access: Access,
  id: string,
  { withFile }: { withFile: boolean },
) {
  requirePermission(access, "resources.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    await lockOpenResource(scope, access, id);
    const version = (await loadVersions(scope, id)).findLast(
      (one) => one.status === "approved",
    );
    if (!version) throw new InputError("form", "Approve it first.");
    const file = (await loadSources(scope, id)).findLast(
      (source) => source.kind === "pdf",
    );
    await endPublication(scope, id);
    await scope.tx.insert(resourcePublications).values({
      tenantId: scope.tenantId,
      resourceId: id,
      versionId: version.id,
      fileSourceId: withFile ? (file?.id ?? null) : null,
      publishedByMembershipId: access.membershipId,
    });
    await recordResource(scope, access, "published", id);
  });
}

export async function unpublish(access: Access, id: string) {
  requirePermission(access, "resources.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    await lockOpenResource(scope, access, id);
    if ((await endPublication(scope, id)).length > 0)
      await recordResource(scope, access, "unpublished", id);
  });
}

/** Archiving also takes it away from students. */
export async function archiveResource(
  access: Access,
  id: string,
  archived: boolean,
) {
  requirePermission(access, "resources.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const resource = await requireOwnResource(scope, access, id);
    if (resource.archived === archived) return;
    if (archived && (await endPublication(scope, id)).length > 0)
      await recordResource(scope, access, "unpublished", id);
    await updateResource(scope, id, {
      archivedAt: archived ? new Date() : null,
    });
    await recordResource(scope, access, archived ? "archived" : "restored", id);
  });
}

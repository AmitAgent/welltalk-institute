import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  resourcePublications,
  resourceSources,
  type SectionKind,
} from "@/db/schema";
import {
  AccessError,
  can,
  requirePermission,
  type Access,
} from "@/modules/access";
import { loadPlaces } from "@/modules/batches";
import { getFileStore } from "@/modules/files/store";
import { loadPublications, loadResources, requireOwnResource } from "./records";

/** Everything a student may know. Drafts, sources, quotes and removed items have no place in this type. */
export type Material = {
  id: string;
  title: string;
  level: string | null;
  batchName: string;
  version: number;
  publishedAt: Date;
  /** The teacher who published it. */
  by: string;
  /** Such as "a lesson described by the teacher" or the name of the PDF. */
  source: string | null;
  aiHelped: boolean;
  /** Set when the teacher also shared the PDF. */
  fileId: string | null;
  sections: {
    kind: SectionKind;
    title: string;
    items: { text: string; more: string }[];
  }[];
};

const known = new WeakMap<TenantScope, Map<string, Promise<string[]>>>();
/** The batches this person studies in today. Asked once in a transaction: a home page needs it for every kind of work. */
export function ownBatchIds(
  scope: TenantScope,
  access: Pick<Access, "membershipId">,
) {
  const here = known.get(scope) ?? new Map<string, Promise<string[]>>();
  known.set(scope, here);
  const ids = here.get(access.membershipId) ?? findBatchIds(scope, access);
  here.set(access.membershipId, ids);
  return ids;
}
const findBatchIds = async (
  scope: TenantScope,
  access: Pick<Access, "membershipId">,
) =>
  (
    await loadPlaces(scope, "student", (t) =>
      eq(t.membershipId, access.membershipId),
    )
  )
    .filter((place) => place.when === "now" && !place.batchArchived)
    .map((place) => place.batchId);

export async function loadMaterial(scope: TenantScope, access: Access) {
  const resources = (
    await loadResources(scope, { batchIds: await ownBatchIds(scope, access) })
  ).filter((resource) => !resource.archived);
  const published = await loadPublications(
    scope,
    resources.map((resource) => resource.id),
  );
  return published.map((one) => ({
    one,
    resource: resources.find((resource) => resource.id === one.resourceId)!,
  }));
}

export async function listMaterial(
  access: Access,
): Promise<Omit<Material, "sections" | "source" | "fileId">[]> {
  requirePermission(access, "resources.read_published");
  return getDatabase().withTenant(access.tenantId, async (scope) =>
    (await loadMaterial(scope, access)).map(({ one, resource }) => ({
      id: resource.id,
      title: resource.title,
      level: resource.level,
      batchName: resource.batchName,
      version: one.version,
      publishedAt: one.publishedAt,
      by: one.publishedBy,
      aiHelped: one.sections.some((section) =>
        section.items.some((item) => item.by === "ai"),
      ),
    })),
  );
}

export async function readMaterial(
  access: Access,
  id: string,
): Promise<Material> {
  if (!can(access, "resources.read_published"))
    throw new AccessError("not_found");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const found = (await loadMaterial(scope, access)).find(
      ({ resource }) => resource.id === id,
    );
    if (!found) throw new AccessError("not_found");
    const { one, resource } = found;
    const [file] = one.fileSourceId
      ? await scope.tx
          .select({ name: resourceSources.fileName })
          .from(resourceSources)
          .where(
            and(
              eq(resourceSources.tenantId, scope.tenantId),
              eq(resourceSources.id, one.fileSourceId),
            ),
          )
      : [];
    return {
      id: resource.id,
      title: resource.title,
      level: resource.level,
      batchName: resource.batchName,
      version: one.version,
      publishedAt: one.publishedAt,
      by: one.publishedBy,
      source: file?.name ?? null,
      aiHelped: one.sections.some((section) =>
        section.items.some((item) => item.by === "ai"),
      ),
      fileId: one.fileSourceId,
      sections: one.sections.map(({ kind, title, items }) => ({
        kind,
        title,
        items: items.map(({ text, more }) => ({ text, more })),
      })),
    };
  });
}

/** Asked again when the file is really read, so a link stops working when the right to it ends. */
async function mayOpen(scope: TenantScope, access: Access, sourceId: string) {
  if (!z.uuid().safeParse(sourceId).success) throw new AccessError("not_found");
  const [source] = await scope.tx
    .select()
    .from(resourceSources)
    .where(
      and(
        eq(resourceSources.tenantId, scope.tenantId),
        eq(resourceSources.id, sourceId),
      ),
    );
  if (!source?.fileKey) throw new AccessError("not_found");
  if (can(access, "resources.manage")) {
    const own = await requireOwnResource(
      scope,
      access,
      source.resourceId,
    ).catch((error: unknown) => {
      if (error instanceof AccessError) return null;
      throw error;
    });
    if (own) return source;
  }
  if (can(access, "resources.read_published")) {
    const [shared] = await scope.tx
      .select({ id: resourcePublications.resourceId })
      .from(resourcePublications)
      .where(
        and(
          eq(resourcePublications.tenantId, scope.tenantId),
          eq(resourcePublications.fileSourceId, sourceId),
          isNull(resourcePublications.endedAt),
        ),
      );
    if (
      shared &&
      (await loadMaterial(scope, access)).some(
        ({ resource }) => resource.id === shared.id,
      )
    )
      return source;
  }
  throw new AccessError("not_found");
}

export const checkFile = (access: Access, sourceId: string) =>
  getDatabase().withTenant(access.tenantId, async (scope) => {
    await mayOpen(scope, access, sourceId);
  });

export async function readFileOf(access: Access, sourceId: string) {
  const source = await getDatabase().withTenant(access.tenantId, (scope) =>
    mayOpen(scope, access, sourceId),
  );
  return {
    name: source.fileName!,
    bytes: await getFileStore().get(source.fileKey!),
  };
}

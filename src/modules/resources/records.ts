import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import type { TenantScope } from "@/db";
import {
  batches,
  learningResources,
  memberships,
  resourcePublications,
  resourceSources,
  resourceVersions,
  type ResourceSection,
} from "@/db/schema";
import { InputError } from "@/lib/input-error";
import { AccessError, type Access } from "@/modules/access";
import { taughtBatches } from "@/modules/activities/records";
import { writeAudit } from "@/modules/audit";

export type Resource = {
  id: string;
  batchId: string;
  batchName: string;
  title: string;
  level: string | null;
  createdBy: string;
  createdAt: Date;
  archived: boolean;
};
export type Source = {
  id: string;
  kind: "description" | "pdf";
  /** The text of each page; empty for a page that is only a picture. */
  pages: string[];
  fileName: string | null;
  addedBy: string;
  createdAt: Date;
};
export type Version = {
  id: string;
  version: number;
  status: "draft" | "approved" | "discarded";
  sections: ResourceSection[];
  writtenBy: string;
  decidedAt: Date | null;
  createdAt: Date;
};

export async function loadResources(
  { tenantId, tx }: TenantScope,
  where: { id: string } | { batchIds: string[] },
): Promise<Resource[]> {
  if ("batchIds" in where && where.batchIds.length === 0) return [];
  const rows = await tx
    .select({
      resource: learningResources,
      batchName: batches.name,
      createdBy: memberships.name,
    })
    .from(learningResources)
    .innerJoin(
      batches,
      and(
        eq(batches.tenantId, learningResources.tenantId),
        eq(batches.id, learningResources.batchId),
      ),
    )
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, learningResources.tenantId),
        eq(memberships.id, learningResources.createdByMembershipId),
      ),
    )
    .where(
      and(
        eq(learningResources.tenantId, tenantId),
        "id" in where
          ? eq(learningResources.id, where.id)
          : inArray(learningResources.batchId, where.batchIds),
      ),
    )
    .orderBy(desc(learningResources.createdAt));
  return rows.map(({ resource, batchName, createdBy }) => ({
    id: resource.id,
    batchId: resource.batchId,
    batchName,
    title: resource.title,
    level: resource.level,
    createdBy,
    createdAt: resource.createdAt,
    archived: resource.archivedAt !== null,
  }));
}

/** Material of a batch this person does not teach today gets the same answer as one that does not exist. */
export async function requireOwnResource(
  scope: TenantScope,
  access: Access,
  id: string,
): Promise<Resource> {
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
  const [resource] = await loadResources(scope, { id });
  if (!resource || !(await taughtBatches(scope, access)).has(resource.batchId))
    throw new AccessError("not_found");
  return resource;
}

/** The same, holding it so that changes wait for each other. */
export async function lockOpenResource(
  scope: TenantScope,
  access: Access,
  id: string,
): Promise<Resource> {
  await requireOwnResource(scope, access, id);
  await scope.tx
    .select({ id: learningResources.id })
    .from(learningResources)
    .where(
      and(
        eq(learningResources.tenantId, scope.tenantId),
        eq(learningResources.id, id),
      ),
    )
    .for("update");
  const resource = await requireOwnResource(scope, access, id);
  if (resource.archived)
    throw new InputError("form", "This is archived. Restore it first.");
  return resource;
}

/** Oldest first. */
export async function loadSources(
  { tenantId, tx }: TenantScope,
  resourceId: string,
): Promise<Source[]> {
  const rows = await tx
    .select({ source: resourceSources, addedBy: memberships.name })
    .from(resourceSources)
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, resourceSources.tenantId),
        eq(memberships.id, resourceSources.addedByMembershipId),
      ),
    )
    .where(
      and(
        eq(resourceSources.tenantId, tenantId),
        eq(resourceSources.resourceId, resourceId),
      ),
    )
    .orderBy(asc(resourceSources.createdAt));
  return rows.map(({ source, addedBy }) => ({
    id: source.id,
    kind: source.kind,
    pages: source.pages,
    fileName: source.fileName,
    addedBy,
    createdAt: source.createdAt,
  }));
}

/** Oldest first. */
export async function loadVersions(
  { tenantId, tx }: TenantScope,
  resourceId: string,
): Promise<Version[]> {
  const rows = await tx
    .select({ version: resourceVersions, writtenBy: memberships.name })
    .from(resourceVersions)
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, resourceVersions.tenantId),
        eq(memberships.id, resourceVersions.writtenByMembershipId),
      ),
    )
    .where(
      and(
        eq(resourceVersions.tenantId, tenantId),
        eq(resourceVersions.resourceId, resourceId),
      ),
    )
    .orderBy(asc(resourceVersions.version));
  return rows.map(({ version, writtenBy }) => ({
    id: version.id,
    version: version.version,
    status: version.status,
    sections: version.sections,
    writtenBy,
    decidedAt: version.decidedAt,
    createdAt: version.createdAt,
  }));
}

export async function loadPublications(
  { tenantId, tx }: TenantScope,
  resourceIds: string[],
) {
  if (resourceIds.length === 0) return [];
  return tx
    .select({
      resourceId: resourcePublications.resourceId,
      versionId: resourcePublications.versionId,
      version: resourceVersions.version,
      sections: resourceVersions.sections,
      fileSourceId: resourcePublications.fileSourceId,
      publishedAt: resourcePublications.publishedAt,
      publishedBy: memberships.name,
    })
    .from(resourcePublications)
    .innerJoin(
      resourceVersions,
      and(
        eq(resourceVersions.tenantId, resourcePublications.tenantId),
        eq(resourceVersions.id, resourcePublications.versionId),
      ),
    )
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, resourcePublications.tenantId),
        eq(memberships.id, resourcePublications.publishedByMembershipId),
      ),
    )
    .where(
      and(
        eq(resourcePublications.tenantId, tenantId),
        inArray(resourcePublications.resourceId, resourceIds),
        isNull(resourcePublications.endedAt),
      ),
    )
    .orderBy(desc(resourcePublications.publishedAt));
}

export const recordResource = (
  scope: TenantScope,
  access: Access,
  change:
    | "created"
    | "changed"
    | "source_added"
    | "drafted"
    | "ai_drafted"
    | "approved"
    | "discarded"
    | "published"
    | "unpublished"
    | "archived"
    | "restored",
  id: string,
  changedFields: string[] = [],
) =>
  writeAudit(scope, {
    actorMembershipId: access.membershipId,
    action: `resource.${change}`,
    resourceType: "resource",
    resourceId: id,
    changedFields,
  });

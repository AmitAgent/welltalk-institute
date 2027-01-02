import { and, asc, eq, inArray } from "drizzle-orm";
import type { TenantScope } from "@/db";
import {
  evaluationNotes,
  evaluations,
  feedbackShares,
  feedbackVersions,
} from "@/db/schema";

/** How far one student or group is, without any of the words. */
export type EvaluationState = {
  id: string;
  activityId: string;
  participantId: string | null;
  groupId: string | null;
  /** 0 while the note is still being written. */
  noteVersion: number;
  /** A draft waits for the teacher, also when an earlier version is shared. */
  hasDraft: boolean;
  shared: boolean;
};

/** The caller has checked permission. */
export async function loadStates(
  { tenantId, tx }: TenantScope,
  activityIds: string[],
): Promise<EvaluationState[]> {
  if (activityIds.length === 0) return [];
  const rows = await tx
    .select()
    .from(evaluations)
    .where(
      and(
        eq(evaluations.tenantId, tenantId),
        inArray(evaluations.activityId, activityIds),
      ),
    )
    .orderBy(asc(evaluations.createdAt));
  const ids = rows.map((row) => row.id);
  if (ids.length === 0) return [];
  const notes = await tx
    .select({
      evaluationId: evaluationNotes.evaluationId,
      version: evaluationNotes.version,
    })
    .from(evaluationNotes)
    .where(
      and(
        eq(evaluationNotes.tenantId, tenantId),
        inArray(evaluationNotes.evaluationId, ids),
      ),
    );
  const drafts = await tx
    .select({ evaluationId: feedbackVersions.evaluationId })
    .from(feedbackVersions)
    .where(
      and(
        eq(feedbackVersions.tenantId, tenantId),
        inArray(feedbackVersions.evaluationId, ids),
        eq(feedbackVersions.status, "draft"),
      ),
    );
  const shares = await tx
    .select({ evaluationId: feedbackShares.evaluationId })
    .from(feedbackShares)
    .where(
      and(
        eq(feedbackShares.tenantId, tenantId),
        inArray(feedbackShares.evaluationId, ids),
      ),
    );
  const versionOf = new Map<string, number>();
  for (const { evaluationId, version } of notes)
    versionOf.set(
      evaluationId,
      Math.max(version, versionOf.get(evaluationId) ?? 0),
    );
  const drafted = new Set(drafts.map((row) => row.evaluationId));
  const shared = new Set(shares.map((row) => row.evaluationId));
  return rows.map((row) => ({
    id: row.id,
    activityId: row.activityId,
    participantId: row.participantId,
    groupId: row.groupId,
    noteVersion: versionOf.get(row.id) ?? 0,
    hasDraft: drafted.has(row.id),
    shared: shared.has(row.id),
  }));
}

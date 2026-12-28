import { and, desc, eq, inArray, or } from "drizzle-orm";
import { getDatabase, type TenantScope } from "@/db";
import {
  activities,
  activityGroups,
  activityParticipants,
  evaluationNotes,
  evaluations,
  feedbackOpenings,
  feedbackVersions,
} from "@/db/schema";
import type { Day } from "@/lib/dates";
import {
  AccessError,
  can,
  requirePermission,
  type Access,
} from "@/modules/access";
import { loadLatestShares, type FeedbackWords } from "./feedback";

/** Everything a student may know. Notes, drafts, reasons, quotes and removed points have no place in this type. */
export type OwnFeedback = FeedbackWords & {
  id: string;
  /** This version of it. A corrected one has another. */
  shareId: string;
  activityId: string;
  batchId: string;
  title: string;
  type: string;
  heldOn: Day;
  /** Null for feedback about this student alone. Otherwise it is for the whole group with this name. */
  group: string | null;
  aiHelped: boolean;
  approvedBy: string;
  sharedAt: Date;
  /** True when it replaced an earlier version that students could read. */
  corrected: boolean;
  /** Only when the teacher chose to show marks in this activity. */
  mark: { given: number; outOf: number } | null;
};

/** Newest first. Chosen in the query itself, so nothing about anyone else is ever read. */
export async function loadShared(
  scope: TenantScope,
  membershipId: string,
): Promise<OwnFeedback[]> {
  const { tenantId, tx } = scope;
  const rows = await tx
    .select({
      id: evaluations.id,
      activityId: activities.id,
      batchId: activities.batchId,
      title: activities.title,
      type: activities.type,
      heldOn: activities.heldOn,
      showMarks: activities.showMarks,
      group: activityGroups.name,
    })
    .from(activityParticipants)
    .innerJoin(
      evaluations,
      and(
        eq(evaluations.tenantId, activityParticipants.tenantId),
        or(
          eq(evaluations.participantId, activityParticipants.id),
          eq(evaluations.groupId, activityParticipants.groupId),
        ),
      ),
    )
    .innerJoin(
      activities,
      and(
        eq(activities.tenantId, evaluations.tenantId),
        eq(activities.id, evaluations.activityId),
      ),
    )
    .leftJoin(
      activityGroups,
      and(
        eq(activityGroups.tenantId, evaluations.tenantId),
        eq(activityGroups.id, evaluations.groupId),
      ),
    )
    .where(
      and(
        eq(activityParticipants.tenantId, tenantId),
        eq(activityParticipants.membershipId, membershipId),
        // Someone who was not there is not part of what the group did.
        eq(activityParticipants.absent, false),
      ),
    )
    .orderBy(desc(activities.heldOn));
  const shares = await loadLatestShares(
    scope,
    rows.map((row) => row.id),
  );
  if (shares.length === 0) return [];
  const words = await tx
    .select({
      id: feedbackVersions.id,
      version: feedbackVersions.version,
      didWell: feedbackVersions.didWell,
      workOn: feedbackVersions.workOn,
      nextStep: feedbackVersions.nextStep,
      aiHelped: feedbackVersions.aiHelped,
      mark: evaluationNotes.mark,
      maxMark: evaluationNotes.maxMark,
    })
    .from(feedbackVersions)
    .innerJoin(
      evaluationNotes,
      and(
        eq(evaluationNotes.tenantId, feedbackVersions.tenantId),
        eq(evaluationNotes.id, feedbackVersions.noteId),
      ),
    )
    .where(
      and(
        eq(feedbackVersions.tenantId, tenantId),
        inArray(
          feedbackVersions.id,
          shares.map((share) => share.versionId),
        ),
      ),
    );
  return rows
    .flatMap(({ showMarks, ...row }) => {
      const share = shares.find((s) => s.evaluationId === row.id);
      const shown = words.find((w) => w.id === share?.versionId);
      if (!share || !shown) return [];
      const { didWell, workOn, nextStep, aiHelped, mark, maxMark } = shown;
      return [
        {
          ...row,
          shareId: share.id,
          didWell,
          workOn,
          nextStep,
          aiHelped,
          approvedBy: share.sharedBy,
          sharedAt: share.sharedAt,
          corrected: share.times > 1,
          mark:
            showMarks && mark !== null && maxMark !== null
              ? { given: mark, outOf: maxMark }
              : null,
        },
      ];
    })
    .sort((a, b) => b.sharedAt.getTime() - a.sharedAt.getTime());
}

/** With whether they have opened it: for the student only, never for a teacher. */
export type FeedbackForMe = OwnFeedback & { opened: boolean };

export async function loadOwnFeedback(
  scope: TenantScope,
  { membershipId }: Pick<Access, "membershipId">,
): Promise<FeedbackForMe[]> {
  const { tenantId, tx } = scope;
  const shared = await loadShared(scope, membershipId);
  if (shared.length === 0) return [];
  const opened = await tx
    .select({ id: feedbackOpenings.shareId })
    .from(feedbackOpenings)
    .where(
      and(
        eq(feedbackOpenings.tenantId, tenantId),
        eq(feedbackOpenings.membershipId, membershipId),
      ),
    );
  return shared.map((one) => ({
    ...one,
    opened: opened.some((share) => share.id === one.shareId),
  }));
}

export async function listOwnFeedback(
  access: Access,
): Promise<FeedbackForMe[]> {
  requirePermission(access, "feedback.read_own");
  return getDatabase().withTenant(access.tenantId, (scope) =>
    loadOwnFeedback(scope, access),
  );
}

/** With the other feedback from the same activity, so a group member sees that they are two different things. */
export async function readOwnFeedback(
  access: Access,
  id: string,
): Promise<{ feedback: FeedbackForMe; other: FeedbackForMe[] }> {
  if (!can(access, "feedback.read_own")) throw new AccessError("not_found");
  const all = await listOwnFeedback(access);
  const feedback = all.find((one) => one.id === id);
  if (!feedback) throw new AccessError("not_found");
  return {
    feedback,
    other: all.filter(
      (one) => one !== feedback && one.activityId === feedback.activityId,
    ),
  };
}

/** The browser says which versions it has shown. One that was corrected in the meantime stays unopened. */
export async function markFeedbackOpened(access: Access, shareIds: string[]) {
  requirePermission(access, "feedback.read_own");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const seen = (await loadOwnFeedback(scope, access)).filter(
      (one) => !one.opened && shareIds.includes(one.shareId),
    );
    if (seen.length === 0) return;
    await scope.tx
      .insert(feedbackOpenings)
      .values(
        seen.map(({ shareId }) => ({
          tenantId: scope.tenantId,
          shareId,
          membershipId: access.membershipId,
        })),
      )
      .onConflictDoNothing();
  });
}

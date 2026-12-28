import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  evaluations,
  feedbackAiDetails,
  feedbackShares,
  feedbackVersions,
  memberships,
} from "@/db/schema";
import { InputError } from "@/lib/input-error";
import {
  AccessError,
  can,
  requirePermission,
  type Access,
} from "@/modules/access";
import {
  loadGroups,
  loadParticipants,
  lockOpenActivity,
  requireOwnActivity,
  targetsOf,
  type Activity,
  type Target,
} from "@/modules/activities/records";
import { WHY, type Point } from "@/modules/ai/feedback-draft";
import { writeAudit } from "@/modules/audit";
import { loadNoteVersions, type NoteVersion } from "./notes";

export type FeedbackWords = {
  didWell: string;
  workOn: string;
  nextStep: string;
};
export type FeedbackVersion = FeedbackWords & {
  id: string;
  version: number;
  noteId: string;
  source: "teacher" | "ai";
  aiHelped: boolean;
  reason: string | null;
  status: "draft" | "approved" | "rejected" | "replaced";
  by: string;
  at: Date;
  /** Who approved or rejected it. Not always who wrote it. */
  decidedBy: string | null;
  /** Set when students can see it, or could until a newer version was shared. */
  sharedAt: Date | null;
};
export type Evaluation = {
  id: string;
  activity: Activity;
  target: Target;
  notes: NoteVersion[];
  /** Oldest first. */
  feedback: FeedbackVersion[];
  /** For each version that AI wrote. */
  ai: Map<string, AiDetails>;
};

/** The caller has checked permission. */
export async function loadFeedback(
  { tenantId, tx }: TenantScope,
  evaluationIds: string[],
): Promise<(FeedbackVersion & { evaluationId: string })[]> {
  if (evaluationIds.length === 0) return [];
  const decider = alias(memberships, "decider");
  const rows = await tx
    .select({
      version: feedbackVersions,
      by: memberships.name,
      decidedBy: decider.name,
      sharedAt: feedbackShares.createdAt,
    })
    .from(feedbackVersions)
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, feedbackVersions.tenantId),
        eq(memberships.id, feedbackVersions.writtenByMembershipId),
      ),
    )
    .leftJoin(
      decider,
      and(
        eq(decider.tenantId, feedbackVersions.tenantId),
        eq(decider.id, feedbackVersions.decidedByMembershipId),
      ),
    )
    .leftJoin(
      feedbackShares,
      and(
        eq(feedbackShares.tenantId, feedbackVersions.tenantId),
        eq(feedbackShares.feedbackVersionId, feedbackVersions.id),
      ),
    )
    .where(
      and(
        eq(feedbackVersions.tenantId, tenantId),
        inArray(feedbackVersions.evaluationId, evaluationIds),
      ),
    )
    .orderBy(asc(feedbackVersions.version));
  return rows.map(({ version: row, by, decidedBy, sharedAt }) => ({
    id: row.id,
    evaluationId: row.evaluationId,
    version: row.version,
    noteId: row.noteId,
    source: row.source,
    aiHelped: row.aiHelped,
    didWell: row.didWell,
    workOn: row.workOn,
    nextStep: row.nextStep,
    reason: row.reason,
    status: row.status,
    by,
    at: row.createdAt,
    decidedBy,
    sharedAt,
  }));
}

export async function activityOf(
  { tenantId, tx }: TenantScope,
  evaluationId: string,
) {
  if (!z.uuid().safeParse(evaluationId).success)
    throw new AccessError("not_found");
  const [row] = await tx
    .select()
    .from(evaluations)
    .where(
      and(eq(evaluations.tenantId, tenantId), eq(evaluations.id, evaluationId)),
    );
  if (!row) throw new AccessError("not_found");
  return row;
}

/** The note and every version of the feedback, for a teacher of the batch. */
export async function readEvaluation(
  access: Access,
  id: string,
): Promise<Evaluation> {
  if (!can(access, "activities.manage")) throw new AccessError("not_found");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const row = await activityOf(scope, id);
    const activity = await requireOwnActivity(scope, access, row.activityId);
    const target = targetsOf({
      ...activity,
      groups: await loadGroups(scope, [activity.id]),
      people: await loadParticipants(scope, [activity.id]),
    }).find((t) => t.id === (row.participantId ?? row.groupId));
    const notes = await loadNoteVersions(scope, [id]);
    // A note that is still being written has no feedback page yet.
    if (!target || notes.length === 0) throw new AccessError("not_found");
    const feedback = await loadFeedback(scope, [id]);
    return {
      id,
      activity,
      target,
      notes,
      feedback,
      ai: await loadAiDetails(
        scope,
        feedback.filter((v) => v.source === "ai").map((v) => v.id),
      ),
    };
  });
}

const words = z
  .string()
  .trim()
  .max(1500, "Use at most 1500 characters.")
  .transform((text) => text.replace(/\r\n?/g, "\n"));
const feedbackSchema = z
  .object({
    didWell: words,
    workOn: words,
    nextStep: words,
    reason: z.string().trim().max(300, "Use at most 300 characters."),
    /** The version the words were made from, so AI help is never forgotten. */
    basedOn: z.uuid().nullable(),
    /** The newest version when the page was opened. */
    seen: z.number().int().min(0),
  })
  .refine((f) => f.didWell || f.workOn || f.nextStep, {
    path: ["didWell"],
    message: "Write at least one of the three.",
  });
export type FeedbackInput = z.input<typeof feedbackSchema>;

/** Holds the activity and reads everything again under the lock. */
async function openFeedback(scope: TenantScope, access: Access, id: string) {
  const row = await activityOf(scope, id);
  await lockOpenActivity(scope, access, row.activityId);
  return {
    note: (await loadNoteVersions(scope, [id])).at(-1),
    versions: await loadFeedback(scope, [id]),
  };
}

export const recordFeedback = (
  scope: TenantScope,
  access: Access,
  change: "drafted" | "ai_drafted" | "shared" | "corrected" | "rejected",
  id: string,
) =>
  writeAudit(scope, {
    actorMembershipId: access.membershipId,
    action: `feedback.${change}`,
    resourceType: "evaluation",
    resourceId: id,
  });

export async function decide(
  { tenantId, tx }: TenantScope,
  access: Access,
  ids: string[],
  status: "approved" | "rejected" | "replaced",
) {
  if (ids.length === 0) return;
  await tx
    .update(feedbackVersions)
    .set({
      status,
      decidedByMembershipId: access.membershipId,
      decidedAt: new Date(),
    })
    .where(
      and(
        eq(feedbackVersions.tenantId, tenantId),
        inArray(feedbackVersions.id, ids),
        eq(feedbackVersions.status, "draft"),
      ),
    );
}

const draftsIn = (versions: FeedbackVersion[]) =>
  versions.filter((v) => v.status === "draft").map((v) => v.id);

async function writeVersion(
  scope: TenantScope,
  access: Access,
  id: string,
  input: FeedbackInput,
) {
  const { basedOn, seen, reason, ...text } = feedbackSchema.parse(input);
  const { note, versions } = await openFeedback(scope, access, id);
  if (!note) throw new InputError("form", "Save the note first.");
  // An AI draft that arrived while the teacher wrote by hand does not get in the way. It is replaced.
  const isAiDraft = (v: FeedbackVersion) =>
    v.source === "ai" && v.status === "draft";
  if (versions.some((v) => v.version > seen && !isAiDraft(v)))
    throw new InputError(
      "form",
      "This feedback was changed on another device. Copy your words, then open the page again to see both.",
    );
  const shared = versions.findLast((v) => v.sharedAt);
  if (shared && !reason)
    throw new InputError("reason", "Say why you are changing it.");
  const base = versions.find((v) => v.id === basedOn);
  if (basedOn && !base) throw new AccessError("not_found");
  // Words written before the note was corrected belong to the old mark, so they become a new version of the new note.
  const unchanged =
    base?.noteId === note.id &&
    base.didWell === text.didWell &&
    base.workOn === text.workOn &&
    base.nextStep === text.nextStep;
  // The same words again: the draft itself is used.
  if (unchanged && base.status === "draft" && (base.reason ?? "") === reason)
    return { version: base.id, others: draftsIn(versions), shared };
  if (unchanged && base === shared)
    throw new InputError(
      "form",
      "Nothing is different from what the student sees.",
    );
  const [row] = await scope.tx
    .insert(feedbackVersions)
    .values({
      ...text,
      tenantId: scope.tenantId,
      evaluationId: id,
      noteId: note.id,
      version: (versions.at(-1)?.version ?? 0) + 1,
      source: "teacher",
      aiHelped: base?.aiHelped ?? false,
      reason: shared ? reason : null,
      writtenByMembershipId: access.membershipId,
    })
    .returning({ id: feedbackVersions.id });
  return { version: row!.id, others: draftsIn(versions), shared };
}

/** Kept for later. Students see nothing of it. */
export async function saveFeedbackDraft(
  access: Access,
  id: string,
  input: FeedbackInput,
) {
  requirePermission(access, "activities.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const { version, others } = await writeVersion(scope, access, id, input);
    await decide(
      scope,
      access,
      others.filter((other) => other !== version),
      "replaced",
    );
    if (!others.includes(version))
      await recordFeedback(scope, access, "drafted", id);
  });
}

/** The teacher's approval and the sharing, in one step that happens completely or not at all. */
export async function approveAndShare(
  access: Access,
  id: string,
  input: FeedbackInput,
) {
  requirePermission(access, "activities.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const { version, others, shared } = await writeVersion(
      scope,
      access,
      id,
      input,
    );
    await decide(
      scope,
      access,
      others.filter((other) => other !== version),
      "replaced",
    );
    await decide(scope, access, [version], "approved");
    await scope.tx.insert(feedbackShares).values({
      tenantId: scope.tenantId,
      evaluationId: id,
      feedbackVersionId: version,
      sharedByMembershipId: access.membershipId,
    });
    await recordFeedback(scope, access, shared ? "corrected" : "shared", id);
  });
}

export async function rejectDraft(
  access: Access,
  id: string,
  versionId: string,
) {
  requirePermission(access, "activities.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const { versions } = await openFeedback(scope, access, id);
    const version = versions.find((v) => v.id === versionId);
    if (!version) throw new AccessError("not_found");
    if (version.status !== "draft")
      throw new InputError("form", "This draft was already decided on.");
    await decide(scope, access, [version.id], "rejected");
    await recordFeedback(scope, access, "rejected", id);
  });
}

/** Newest share first, for each evaluation. The caller has checked permission. */
export async function loadLatestShares(
  { tenantId, tx }: TenantScope,
  evaluationIds: string[],
) {
  if (evaluationIds.length === 0) return [];
  return tx
    .selectDistinctOn([feedbackShares.evaluationId], {
      id: feedbackShares.id,
      evaluationId: feedbackShares.evaluationId,
      versionId: feedbackShares.feedbackVersionId,
      sharedAt: feedbackShares.createdAt,
      sharedBy: memberships.name,
      /** More than once means that it was corrected. */
      times: sql<number>`(count(*) over (partition by ${feedbackShares.evaluationId}))::int`,
    })
    .from(feedbackShares)
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, feedbackShares.tenantId),
        eq(memberships.id, feedbackShares.sharedByMembershipId),
      ),
    )
    .innerJoin(
      feedbackVersions,
      and(
        eq(feedbackVersions.tenantId, feedbackShares.tenantId),
        eq(feedbackVersions.id, feedbackShares.feedbackVersionId),
      ),
    )
    .where(
      and(
        eq(feedbackShares.tenantId, tenantId),
        inArray(feedbackShares.evaluationId, evaluationIds),
      ),
    )
    .orderBy(feedbackShares.evaluationId, desc(feedbackVersions.version));
}

export type AiDetails = {
  model: string;
  points: Point[];
  removed: { text: string; why: string }[];
};

/** The caller has checked permission. Never for students. */
export async function loadAiDetails(
  { tenantId, tx }: TenantScope,
  versionIds: string[],
): Promise<Map<string, AiDetails>> {
  if (versionIds.length === 0) return new Map();
  const rows = await tx
    .select()
    .from(feedbackAiDetails)
    .where(
      and(
        eq(feedbackAiDetails.tenantId, tenantId),
        inArray(feedbackAiDetails.feedbackVersionId, versionIds),
      ),
    );
  return new Map(
    rows.map((row) => [
      row.feedbackVersionId,
      {
        model: row.model,
        points: row.points,
        removed: row.removed.map(({ text, why }) => ({
          text,
          why: WHY[why as keyof typeof WHY] ?? "",
        })),
      },
    ]),
  );
}

import { and, eq, gte, sql } from "drizzle-orm";
import { getDatabase, type TenantScope } from "@/db";
import {
  activityParticipants,
  aiUsage,
  batchEnrollments,
  batches,
  courses,
  feedbackAiDetails,
  feedbackVersions,
  memberships,
  teacherAssignments,
} from "@/db/schema";
import { dayIn } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import { InputError } from "@/lib/input-error";
import { logError } from "@/lib/log";
import { AccessError, requirePermission, type Access } from "@/modules/access";
import { loadGroups, lockOpenActivity } from "@/modules/activities/records";
import {
  PROMPT_VERSION,
  readDraft,
  requestFor,
  type Draft,
} from "@/modules/ai/feedback-draft";
import { ProviderError, type TextAnswer } from "@/modules/ai/provider";
import { redact, type Private } from "@/modules/ai/redact";
import {
  aiSettings,
  costOf,
  worstCost,
  type AiSettings,
} from "@/modules/ai/settings";
import { activityOf, decide, loadFeedback, recordFeedback } from "./feedback";
import { loadNoteVersions } from "./notes";

const BY_HAND = "Your note is safe. Write the feedback by hand, or try again.";
const PROBLEMS = {
  timeout: `The AI took too long. ${BY_HAND}`,
  unavailable: `The AI cannot be reached right now. ${BY_HAND}`,
  refused: `The AI service refused the request. ${BY_HAND} If it happens again, tell the person who looks after WellTalk.`,
  cut_off: `The AI's answer was cut off. ${BY_HAND}`,
  unreadable: `The AI's answer could not be used. ${BY_HAND}`,
};
export const OVER_BUDGET =
  "This month's AI budget is used up. Write the feedback by hand.";

/** Turns a refusal into what the teacher reads. */
const refuse = (message: string): never => {
  throw new InputError("ai", message);
};

/** Starts on the first of the month at the institute. */
const monthStart = () => {
  const { TIME_ZONE: zone } = getEnv();
  return sql`(${`${dayIn(zone).slice(0, 7)}-01`}::timestamp at time zone ${zone})`;
};

async function spentThisMonth({ tenantId, tx }: TenantScope) {
  const [row] = await tx
    .select({
      total: sql<string>`coalesce(sum(coalesce(${aiUsage.cost}, ${aiUsage.reservedCost})), 0)`,
    })
    .from(aiUsage)
    .where(
      and(eq(aiUsage.tenantId, tenantId), gte(aiUsage.createdAt, monthStart())),
    );
  return Number(row!.total);
}

/** Every name that could be in a note about this activity: all students the batch ever had, and all its teachers. */
async function loadPrivate(
  scope: TenantScope,
  activity: { id: string; batchId: string },
): Promise<Private> {
  const { tenantId, tx } = scope;
  const namesFrom = async (
    table: typeof batchEnrollments | typeof teacherAssignments,
  ) =>
    (
      await tx
        .selectDistinct({ name: memberships.name })
        .from(memberships)
        .innerJoin(
          table,
          and(
            eq(table.tenantId, memberships.tenantId),
            eq(table.membershipId, memberships.id),
          ),
        )
        .where(
          and(
            eq(table.tenantId, tenantId),
            eq(table.batchId, activity.batchId),
          ),
        )
    ).map((row) => row.name);
  const listed = await tx
    .select({ name: memberships.name })
    .from(activityParticipants)
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, activityParticipants.tenantId),
        eq(memberships.id, activityParticipants.membershipId),
      ),
    )
    .where(
      and(
        eq(activityParticipants.tenantId, tenantId),
        eq(activityParticipants.activityId, activity.id),
      ),
    );
  const [place] = await tx
    .select({ batch: batches.name, course: courses.name })
    .from(batches)
    .innerJoin(
      courses,
      and(
        eq(courses.tenantId, batches.tenantId),
        eq(courses.id, batches.courseId),
      ),
    )
    .where(
      and(eq(batches.tenantId, tenantId), eq(batches.id, activity.batchId)),
    );
  const groups = await loadGroups(scope, [activity.id]);
  return {
    students: [
      ...(await namesFrom(batchEnrollments)),
      ...listed.map((row) => row.name),
    ],
    teachers: await namesFrom(teacherAssignments),
    places: [place!.batch, place!.course, ...groups.map((group) => group.name)],
  };
}

export type AiState = "off" | "ready" | "over_budget";

/** For the page. The budget is checked again, exactly, when a draft is asked for. */
export async function aiState(
  access: Access,
  settings = aiSettings(),
): Promise<AiState> {
  requirePermission(access, "activities.manage");
  if (!settings) return "off";
  const spent = await getDatabase().withTenant(access.tenantId, spentThisMonth);
  return spent < settings.monthlyBudget ? "ready" : "over_budget";
}

/** Someone pressed twice. After this long the first request has certainly ended. */
const RUNNING_MS = 60_000;

/** The note to work from, with its worst-case cost already taken from the month's budget. */
async function reserve(
  scope: TenantScope,
  access: Access,
  evaluationId: string,
  settings: AiSettings,
) {
  const { tenantId, tx } = scope;
  const row = await activityOf(scope, evaluationId);
  const activity = await lockOpenActivity(scope, access, row.activityId);
  const note = (await loadNoteVersions(scope, [evaluationId])).at(-1);
  if (!note) throw new AccessError("not_found");
  if (!/\p{L}/u.test(note.note))
    refuse("There are no words in the note to work from.");
  const safe = redact(note.note, await loadPrivate(scope, activity));
  const request = requestFor(safe.text, row.groupId ? "group" : "student");
  const reservedCost = worstCost(settings, request);
  // One at a time for the institute, so two requests cannot both take the last of the budget.
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`ai-budget:${tenantId}`}, 0))`,
  );
  const running = await tx.$count(
    aiUsage,
    and(
      eq(aiUsage.tenantId, tenantId),
      eq(aiUsage.evaluationId, evaluationId),
      eq(aiUsage.status, "reserved"),
      gte(aiUsage.createdAt, new Date(Date.now() - RUNNING_MS)),
    ),
  );
  if (running > 0) refuse("A draft is already being written. Wait a moment.");
  if ((await spentThisMonth(scope)) + reservedCost > settings.monthlyBudget)
    refuse(OVER_BUDGET);
  const [usage] = await tx
    .insert(aiUsage)
    .values({
      tenantId,
      evaluationId,
      requestedByMembershipId: access.membershipId,
      model: settings.provider.model,
      promptVersion: PROMPT_VERSION,
      reservedCost,
    })
    .returning({ id: aiUsage.id });
  const seen = (await loadFeedback(scope, [evaluationId])).at(-1)?.version ?? 0;
  return { usageId: usage!.id, note, safe, request, seen };
}

/** The real cost. Without the provider's own numbers the reserved cost stays. */
async function settle(
  { tenantId, tx }: TenantScope,
  settings: AiSettings,
  usageId: string,
  status: "done" | "failed",
  usage: TextAnswer["usage"],
  free = false,
) {
  await tx
    .update(aiUsage)
    .set({
      status,
      cost: free ? 0 : usage ? costOf(settings, usage) : null,
      inputTokens: usage?.inputTokens ?? null,
      outputTokens: usage?.outputTokens ?? null,
      finishedAt: new Date(),
    })
    .where(and(eq(aiUsage.tenantId, tenantId), eq(aiUsage.id, usageId)));
}

/**
 * Asks for wording and saves it as a draft that students cannot see. No database lock is held while waiting, so the
 * teacher can go on by hand, and what they save meanwhile wins.
 */
export async function draftWithAi(
  access: Access,
  evaluationId: string,
  settings = aiSettings(),
): Promise<void> {
  requirePermission(access, "activities.manage");
  if (!settings) return refuse("AI is switched off. Write by hand.");
  const database = getDatabase();
  const { usageId, note, safe, request, seen } = await database.withTenant(
    access.tenantId,
    (scope) => reserve(scope, access, evaluationId, settings),
  );

  let answer: TextAnswer;
  let draft: Draft | null;
  try {
    answer = await settings.provider.complete(request);
    draft = readDraft(answer.text, safe);
  } catch (error) {
    const known = error instanceof ProviderError ? error : null;
    await database.withTenant(access.tenantId, (scope) =>
      settle(
        scope,
        settings,
        usageId,
        "failed",
        known?.usage ?? null,
        known?.free,
      ),
    );
    if (!known) throw error;
    logError("ai.failed", known, { tenantId: access.tenantId });
    return refuse(PROBLEMS[known.kind]);
  }

  // By itself, so the cost is written down even when the draft cannot be saved.
  await database.withTenant(access.tenantId, (scope) =>
    settle(scope, settings, usageId, draft ? "done" : "failed", answer.usage),
  );
  if (!draft) return refuse(PROBLEMS.unreadable);
  const { points, removed, ...words } = draft;
  if (points.length === 0)
    return refuse(
      "The AI found nothing in the note that it could reword. Write the feedback by hand.",
    );
  await database.withTenant(access.tenantId, async (scope) => {
    const { tenantId, tx } = scope;
    // Everything again, because access, the activity or the words may have changed while it was waiting.
    const row = await activityOf(scope, evaluationId);
    await lockOpenActivity(scope, access, row.activityId);
    const versions = await loadFeedback(scope, [evaluationId]);
    if ((versions.at(-1)?.version ?? 0) !== seen)
      refuse(
        "The feedback was changed while the AI was writing, so its draft was left out.",
      );
    const [version] = await tx
      .insert(feedbackVersions)
      .values({
        tenantId,
        evaluationId,
        noteId: note.id,
        version: seen + 1,
        source: "ai",
        aiHelped: true,
        ...words,
        writtenByMembershipId: access.membershipId,
      })
      .returning({ id: feedbackVersions.id });
    await tx.insert(feedbackAiDetails).values({
      tenantId,
      feedbackVersionId: version!.id,
      usageId,
      model: settings.provider.model,
      promptVersion: PROMPT_VERSION,
      points,
      removed,
    });
    await decide(
      scope,
      access,
      versions.filter((v) => v.status === "draft").map((v) => v.id),
      "replaced",
    );
    await recordFeedback(scope, access, "ai_drafted", evaluationId);
  });
}

import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  activityParticipants,
  batchEnrollments,
  batches,
  courses,
  feedbackAiDetails,
  feedbackVersions,
  memberships,
  teacherAssignments,
} from "@/db/schema";
import { wordsIn } from "@/lib/hidden-words";
import { AccessError, requirePermission, type Access } from "@/modules/access";
import { allAdults } from "@/modules/access/readiness";
import {
  loadGroups,
  lockOpenActivity,
  requireOwnActivity,
} from "@/modules/activities/records";
import { ask, hasBudget, refuse, reserve } from "@/modules/ai/budget";
import {
  PROMPT_VERSION,
  readDraft,
  requestFor,
} from "@/modules/ai/feedback-draft";
import { redact, type Private } from "@/modules/ai/redact";
import { aiSettings, type AiSettings } from "@/modules/ai/settings";
import { activityOf, decide, loadFeedback, recordFeedback } from "./feedback";
import { loadNoteVersions } from "./notes";

const BY_HAND = "Your note is safe. Write the feedback by hand, or try again.";
export const OVER_BUDGET =
  "This month's AI budget is used up. Write the feedback by hand.";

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

export type AiState = "off" | "ready" | "over_budget" | "not_available";

export const NOT_AVAILABLE =
  "AI drafts are not available for this feedback. Write it by hand.";

/** The one place that decides it. The reason is never told: it would show the teacher a student's age. */
async function mayUseAi(
  scope: TenantScope,
  row: {
    activityId: string;
    groupId: string | null;
    participantId: string | null;
  },
  settings: AiSettings,
) {
  if (settings.under18) return true;
  const { tenantId, tx } = scope;
  // Absent members count too: a note about a group can be about anyone in it.
  const people = await tx
    .select({ id: activityParticipants.membershipId })
    .from(activityParticipants)
    .where(
      and(
        eq(activityParticipants.tenantId, tenantId),
        eq(activityParticipants.activityId, row.activityId),
        row.groupId
          ? eq(activityParticipants.groupId, row.groupId)
          : eq(activityParticipants.id, row.participantId!),
      ),
    );
  return (
    people.length > 0 &&
    allAdults(
      scope,
      people.map((person) => person.id),
    )
  );
}

/** For the page. The budget is checked again, exactly, when a draft is asked for. */
export async function aiState(
  access: Access,
  evaluationId: string,
  settings = aiSettings(),
): Promise<AiState> {
  requirePermission(access, "activities.manage");
  if (!settings) return "off";
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const row = await activityOf(scope, evaluationId);
    await requireOwnActivity(scope, access, row.activityId);
    if (!(await mayUseAi(scope, row, settings))) return "not_available";
    return (await hasBudget(scope, settings)) ? "ready" : "over_budget";
  });
}

/** The note as it would be sent, after every check that does not cost money. */
async function prepare(
  scope: TenantScope,
  access: Access,
  evaluationId: string,
  settings: AiSettings,
  hidden: readonly string[],
) {
  const row = await activityOf(scope, evaluationId);
  const activity = await lockOpenActivity(scope, access, row.activityId);
  const note = (await loadNoteVersions(scope, [evaluationId])).at(-1);
  if (!note) throw new AccessError("not_found");
  if (!(await mayUseAi(scope, row, settings))) refuse(NOT_AVAILABLE);
  if (!/\p{L}/u.test(note.note))
    refuse("There are no words in the note to work from.");
  const safe = redact(note.note, await loadPrivate(scope, activity), hidden);
  return { row, note, safe };
}

/** Only shown to the teacher. Nothing is sent. */
export async function previewForAi(
  access: Access,
  evaluationId: string,
  settings = aiSettings(),
): Promise<{ text: string }> {
  requirePermission(access, "activities.manage");
  if (!settings) return refuse("AI is switched off. Write by hand.");
  return getDatabase().withTenant(access.tenantId, async (scope) => ({
    text: (await prepare(scope, access, evaluationId, settings, [])).safe.text,
  }));
}

/** What the teacher saw and agreed to send, and which words they had tapped to hide. */
const confirmedSchema = z.object({
  text: z.string().max(20_000),
  hidden: z.array(z.string().max(4000)).max(2000),
});
export type Confirmed = z.infer<typeof confirmedSchema>;

/** The note to work from, with its worst-case cost already taken from the month's budget. */
async function take(
  scope: TenantScope,
  access: Access,
  evaluationId: string,
  settings: AiSettings,
  confirmed: Confirmed,
) {
  const { row, note, safe } = await prepare(
    scope,
    access,
    evaluationId,
    settings,
    confirmed.hidden,
  );
  // Worked out again here, so a browser cannot send other words, and a note or name changed since is seen again first.
  if (safe.text !== confirmed.text)
    refuse("The note or a name has changed. Check the text again.");
  if (wordsIn(safe.text).length === 0)
    refuse("Every word is hidden, so there is nothing to work from.");
  const request = requestFor(safe.text, row.groupId ? "group" : "student");
  const usageId = await reserve(
    scope,
    access,
    settings,
    request,
    { evaluationId },
    PROMPT_VERSION,
    OVER_BUDGET,
  );
  const seen = (await loadFeedback(scope, [evaluationId])).at(-1)?.version ?? 0;
  return { usageId, note, safe, request, seen };
}

/**
 * Asks for wording and saves it as a draft that students cannot see. No database lock is held while waiting, so the
 * teacher can go on by hand, and what they save meanwhile wins.
 */
export async function draftWithAi(
  access: Access,
  evaluationId: string,
  input: Confirmed,
  settings = aiSettings(),
): Promise<void> {
  requirePermission(access, "activities.manage");
  const confirmed = confirmedSchema.parse(input);
  if (!settings) return refuse("AI is switched off. Write by hand.");
  const database = getDatabase();
  const { usageId, note, safe, request, seen } = await database.withTenant(
    access.tenantId,
    (scope) => take(scope, access, evaluationId, settings, confirmed),
  );

  const draft = await ask(
    access,
    settings,
    usageId,
    request,
    (answer) => readDraft(answer, safe),
    BY_HAND,
  );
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

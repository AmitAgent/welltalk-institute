import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDatabase } from "@/db";
import { memberships } from "@/db/schema";
import { AccessError, can, type Access } from "@/modules/access";
import {
  loadActivities,
  loadGroups,
  loadParticipants,
  taughtBatches,
  type Activity,
} from "@/modules/activities/records";
import { loadPlaces } from "@/modules/batches";
import { loadFeedback, type FeedbackVersion } from "./feedback";
import { loadNoteVersions, type NoteVersion } from "./notes";
import { loadStates } from "./state";

export type HistoryEntry = {
  activity: Activity;
  absent: boolean;
  /** The student's own note, and separately the one about their group. Never mixed. */
  items: {
    evaluationId: string;
    /** Null for the student's own. */
    group: string | null;
    notes: NoteVersion[];
    feedback: FeedbackVersion[];
  }[];
};

/** For a teacher: what one student did in the batches this teacher has today, newest first. */
export async function readStudentHistory(
  access: Access,
  studentId: string,
): Promise<{ name: string; entries: HistoryEntry[] }> {
  if (
    !can(access, "activities.manage") ||
    !z.uuid().safeParse(studentId).success
  )
    throw new AccessError("not_found");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const { tenantId, tx } = scope;
    const batchIds = [...(await taughtBatches(scope, access)).keys()];
    const activities = await loadActivities(scope, { batchIds });
    const ids = activities.map((activity) => activity.id);
    const mine = (await loadParticipants(scope, ids)).filter(
      (p) => p.personId === studentId,
    );
    const enrolled = (
      await loadPlaces(scope, "student", (t) => eq(t.membershipId, studentId))
    ).some((place) => batchIds.includes(place.batchId));
    if (mine.length === 0 && !enrolled) throw new AccessError("not_found");
    const [person] = await tx
      .select({ name: memberships.name })
      .from(memberships)
      .where(
        and(eq(memberships.tenantId, tenantId), eq(memberships.id, studentId)),
      );
    const groups = await loadGroups(scope, ids);
    const states = (await loadStates(scope, ids)).filter(
      (state) =>
        state.noteVersion > 0 &&
        mine.some(
          (p) =>
            state.participantId === p.id ||
            (!p.absent && !!p.groupId && state.groupId === p.groupId),
        ),
    );
    const evaluationIds = states.map((state) => state.id);
    const notes = await loadNoteVersions(scope, evaluationIds);
    const feedback = await loadFeedback(scope, evaluationIds);
    return {
      name: person!.name,
      entries: activities.flatMap((activity) => {
        const me = mine.find((p) => p.activityId === activity.id);
        if (!me) return [];
        return [
          {
            activity,
            absent: me.absent,
            items: states
              .filter((state) => state.activityId === activity.id)
              .sort((a, b) => Number(!!a.groupId) - Number(!!b.groupId))
              .map((state) => ({
                evaluationId: state.id,
                group:
                  groups.find((group) => group.id === state.groupId)?.name ??
                  null,
                notes: notes.filter((n) => n.evaluationId === state.id),
                feedback: feedback.filter((f) => f.evaluationId === state.id),
              })),
          },
        ];
      }),
    };
  });
}

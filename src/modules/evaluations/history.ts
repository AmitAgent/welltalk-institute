import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDatabase } from "@/db";
import { memberships } from "@/db/schema";
import { addDays, type Day } from "@/lib/dates";
import { today } from "@/lib/today";
import {
  AccessError,
  can,
  requirePermission,
  type Access,
} from "@/modules/access";
import {
  loadActivities,
  loadGroups,
  loadParticipants,
  targetsOf,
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

export const PROGRESS_DAYS = 30;
const HELD_DAYS = 7;

export type Progress = {
  batches: Map<string, { shared: number; total: number }>;
  /** Held in the last seven days, newest first. */
  held: { id: string; title: string; batchName: string; heldOn: Day }[];
  /** Completed, and someone still waits for feedback. */
  waiting: {
    id: string;
    title: string;
    batchName: string;
    heldOn: Day;
    waiting: number;
  }[];
};

/**
 * For the Director: only counts. One is expected for each student who took part, or for each group in a group activity.
 * No note, mark or feedback text is read here.
 */
export async function readProgress(access: Access): Promise<Progress> {
  requirePermission(access, "feedback.progress");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const from = addDays(today(), 1 - PROGRESS_DAYS);
    const heldFrom = addDays(today(), 1 - HELD_DAYS);
    const activities = (await loadActivities(scope, "open_batches")).filter(
      (a) =>
        !a.archived &&
        a.heldOn >= from &&
        (a.status === "in_progress" || a.status === "completed"),
    );
    const ids = activities.map((activity) => activity.id);
    const people = await loadParticipants(scope, ids);
    const groups = await loadGroups(scope, ids);
    const states = await loadStates(scope, ids);
    const batches: Progress["batches"] = new Map();
    const waiting: Progress["waiting"] = [];
    for (const activity of activities) {
      const here = (row: { activityId: string }) =>
        row.activityId === activity.id;
      const expected = targetsOf({
        ...activity,
        groups: groups.filter(here),
        people: people.filter(here),
      }).filter((target) => target.expected);
      const shared = expected.filter((target) =>
        states.some(
          (s) => s.shared && (s.participantId ?? s.groupId) === target.id,
        ),
      ).length;
      const old = batches.get(activity.batchId) ?? { shared: 0, total: 0 };
      batches.set(activity.batchId, {
        shared: old.shared + shared,
        total: old.total + expected.length,
      });
      const { id, title, batchName, heldOn, status } = activity;
      if (status === "completed" && shared < expected.length)
        waiting.push({
          id,
          title,
          batchName,
          heldOn,
          waiting: expected.length - shared,
        });
    }
    return {
      batches,
      held: activities
        .filter((activity) => activity.heldOn >= heldFrom)
        .map(({ id, title, batchName, heldOn }) => ({
          id,
          title,
          batchName,
          heldOn,
        })),
      waiting,
    };
  });
}

import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import type { TenantScope } from "@/db";
import {
  activities,
  activityGroups,
  activityParticipants,
  batches,
  courses,
  memberships,
  type ActivityStatus,
  type GroupFeedback,
} from "@/db/schema";
import type { Day } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import { AccessError, type Access } from "@/modules/access";
import { writeAudit } from "@/modules/audit";
import { loadPlaces } from "@/modules/batches";

export type Activity = {
  id: string;
  batchId: string;
  batchName: string;
  courseName: string;
  title: string;
  type: string;
  heldOn: Day;
  instructions: string | null;
  mode: "individual" | "group";
  criteria: string[];
  /** Null when this activity has no marks. */
  maxMark: number | null;
  /** Both are the Director's choice for the batch: see `batches` in the schema. */
  showMarks: boolean;
  groupFeedback: GroupFeedback;
  status: ActivityStatus;
  archived: boolean;
};
export type Group = { id: string; name: string };
export type Participant = {
  id: string;
  personId: string;
  name: string;
  groupId: string | null;
  presenter: boolean;
  absent: boolean;
};

/**
 * The batches this person teaches today, by id. Everything about an activity goes through here, so when an assignment
 * ends or a batch is archived, its activities and notes close at the same moment.
 */
export async function taughtBatches(scope: TenantScope, access: Access) {
  const places = await loadPlaces(scope, "teacher", (t) =>
    eq(t.membershipId, access.membershipId),
  );
  return new Map(
    places
      .filter((place) => place.when === "now" && !place.batchArchived)
      .map((place) => [place.batchId, place.batchName]),
  );
}

export async function loadActivities(
  { tenantId, tx }: TenantScope,
  where: { id: string } | { batchIds: string[] } | "open_batches",
): Promise<Activity[]> {
  const rows = await tx
    .select({
      activity: activities,
      batchName: batches.name,
      showMarks: batches.showMarks,
      groupFeedback: batches.groupFeedback,
      courseName: courses.name,
    })
    .from(activities)
    .innerJoin(
      batches,
      and(
        eq(batches.tenantId, activities.tenantId),
        eq(batches.id, activities.batchId),
      ),
    )
    .innerJoin(
      courses,
      and(
        eq(courses.tenantId, batches.tenantId),
        eq(courses.id, batches.courseId),
      ),
    )
    .where(
      and(
        eq(activities.tenantId, tenantId),
        where === "open_batches"
          ? isNull(batches.archivedAt)
          : "id" in where
            ? eq(activities.id, where.id)
            : inArray(activities.batchId, where.batchIds),
      ),
    )
    .orderBy(desc(activities.heldOn), desc(activities.createdAt));
  return rows.map(({ activity, ...batch }) => ({
    id: activity.id,
    batchId: activity.batchId,
    ...batch,
    title: activity.title,
    type: activity.type,
    heldOn: activity.heldOn,
    instructions: activity.instructions,
    mode: activity.mode,
    criteria: activity.criteria,
    maxMark: activity.maxMark,
    status: activity.status,
    archived: activity.archivedAt !== null,
  }));
}

/** Another teacher's activity gets the same answer as one that does not exist. */
export async function requireOwnActivity(
  scope: TenantScope,
  access: Access,
  id: string,
): Promise<Activity> {
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
  const [activity] = await loadActivities(scope, { id });
  if (!activity || !(await taughtBatches(scope, access)).has(activity.batchId))
    throw new AccessError("not_found");
  return activity;
}

/** The same check, holding the activity so that changes to it and its notes wait for each other. */
export async function lockActivity(
  scope: TenantScope,
  access: Access,
  id: string,
): Promise<Activity> {
  await requireOwnActivity(scope, access, id);
  await scope.tx
    .select({ id: activities.id })
    .from(activities)
    .where(and(eq(activities.tenantId, scope.tenantId), eq(activities.id, id)))
    .for("update");
  // Read again: it may have changed while we waited.
  return requireOwnActivity(scope, access, id);
}

export async function lockOpenActivity(
  scope: TenantScope,
  access: Access,
  id: string,
) {
  const activity = await lockActivity(scope, access, id);
  if (activity.archived)
    throw new InputError(
      "form",
      "This activity is archived. Restore it first.",
    );
  return activity;
}

export async function loadGroups(
  { tenantId, tx }: TenantScope,
  activityIds: string[],
): Promise<(Group & { activityId: string })[]> {
  if (activityIds.length === 0) return [];
  return tx
    .select({
      id: activityGroups.id,
      name: activityGroups.name,
      activityId: activityGroups.activityId,
    })
    .from(activityGroups)
    .where(
      and(
        eq(activityGroups.tenantId, tenantId),
        inArray(activityGroups.activityId, activityIds),
      ),
    )
    .orderBy(asc(activityGroups.position));
}

export async function loadParticipants(
  { tenantId, tx }: TenantScope,
  activityIds: string[],
): Promise<(Participant & { activityId: string })[]> {
  if (activityIds.length === 0) return [];
  return tx
    .select({
      id: activityParticipants.id,
      activityId: activityParticipants.activityId,
      personId: memberships.id,
      name: memberships.name,
      groupId: activityParticipants.groupId,
      presenter: activityParticipants.presenter,
      absent: activityParticipants.absent,
    })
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
        inArray(activityParticipants.activityId, activityIds),
      ),
    )
    .orderBy(asc(memberships.name), asc(activityParticipants.id));
}

export const recordActivity = (
  scope: TenantScope,
  access: Access,
  change:
    | "created"
    | "changed"
    | "status_changed"
    | "people_changed"
    | "archived"
    | "restored"
    | "deleted",
  id: string,
  changedFields: string[] = [],
) =>
  writeAudit(scope, {
    actorMembershipId: access.membershipId,
    action: `activity.${change}`,
    resourceType: "activity",
    resourceId: id,
    changedFields,
  });

/** Before it starts, the list follows the batch in both directions. Afterwards nobody is taken off by themselves. */
export const isPlanned = ({ status }: Pick<Activity, "status">) =>
  status === "draft" || status === "ready";

export { targetsOf, type Target, type TargetKind } from "./targets";

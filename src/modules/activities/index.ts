import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  activities,
  ACTIVITY_MODES,
  activityGroups,
  activityParticipants,
  type ActivityStatus,
} from "@/db/schema";
import { InputError } from "@/lib/input-error";
import { today } from "@/lib/today";
import {
  AccessError,
  can,
  requirePermission,
  type Access,
} from "@/modules/access";
import { loadStates, type EvaluationState } from "@/modules/evaluations/state";
import { compareWithBatch, followBatch } from "./people";
import {
  isPlanned,
  loadActivities,
  loadGroups,
  loadParticipants,
  lockActivity,
  lockOpenActivity,
  recordActivity,
  requireOwnActivity,
  targetsOf,
  taughtBatches,
  type Activity,
  type Group,
  type Participant,
  type Target,
} from "./records";

export { savePeople, updateList, type PeopleInput } from "./people";
export type { Activity, Group, Participant, Target } from "./records";
export type { ActivityStatus } from "@/db/schema";

/** Offered while typing. Any other words are just as good. */
export const TYPE_SUGGESTIONS = [
  "Public speaking",
  "Presentation",
  "Debate",
  "Group discussion",
  "Podcast",
  "Storytelling",
  "Impromptu speaking",
  "Role-play",
];

/** A student or group, and how far their note and feedback are. */
export type TargetState = Target & { state: EvaluationState | null };

export type ActivitySummary = Activity & {
  /** Everyone on the list, also the absent. */
  people: number;
  targets: TargetState[];
  hasNotes: boolean;
};

function withStates(targets: Target[], states: EvaluationState[]) {
  return targets.map((target): TargetState => ({
    ...target,
    state:
      states.find((s) => (s.participantId ?? s.groupId) === target.id) ?? null,
  }));
}

/** Every activity of the batches this teacher has today, newest day first. */
export async function listActivities(
  access: Access,
): Promise<ActivitySummary[]> {
  requirePermission(access, "activities.manage");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const batchIds = [...(await taughtBatches(scope, access)).keys()];
    if (batchIds.length === 0) return [];
    const found = await loadActivities(scope, { batchIds });
    const ids = found.map((activity) => activity.id);
    const people = await loadParticipants(scope, ids);
    const groups = await loadGroups(scope, ids);
    const states = await loadStates(scope, ids);
    return found.map((activity) => {
      const here = (row: { activityId: string }) =>
        row.activityId === activity.id;
      const mine = people.filter(here);
      return {
        ...activity,
        people: mine.length,
        hasNotes: states.some(here),
        targets: withStates(
          targetsOf({
            ...activity,
            groups: groups.filter(here),
            people: mine,
          }),
          states.filter(here),
        ),
      };
    });
  });
}

export async function readActivity(
  access: Access,
  id: string,
): Promise<
  Activity & {
    groups: Group[];
    people: Participant[];
    targets: TargetState[];
    hasNotes: boolean;
    /** Students of the batch on that day who are missing from the list, and the other way round before it starts. */
    listIsOld: { toAdd: number; toRemove: number };
  }
> {
  if (!can(access, "activities.manage")) throw new AccessError("not_found");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const activity = await requireOwnActivity(scope, access, id);
    const { toAdd, toRemove } = await compareWithBatch(scope, activity);
    const groups = await loadGroups(scope, [id]);
    const people = await loadParticipants(scope, [id]);
    const states = await loadStates(scope, [id]);
    return {
      ...activity,
      groups,
      people,
      targets: withStates(targetsOf({ ...activity, groups, people }), states),
      hasNotes: states.length > 0,
      listIsOld: {
        toAdd: toAdd.length,
        toRemove: isPlanned(activity) ? toRemove.length : 0,
      },
    };
  });
}

const CRITERIA = 12;
const activitySchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Enter a title.")
    .max(120, "Use at most 120 characters."),
  type: z
    .string()
    .trim()
    .min(1, "Say what kind of activity it is, in your own words.")
    .max(60, "Use at most 60 characters."),
  heldOn: z.iso
    .date("Enter the day.")
    .refine((day) => day >= "2020-01-01" && day < "2100", "Check the year."),
  instructions: z
    .string()
    .trim()
    .max(2000, "Use at most 2000 characters.")
    .transform((text) => text || null),
  mode: z.enum(ACTIVITY_MODES, "Choose one."),
  /** One on each line, as typed. */
  criteria: z
    .string()
    .transform((text) => {
      const lines = text.split(/\r?\n/).map((line) => line.trim());
      const kept = new Map<string, string>();
      for (const line of lines)
        if (line && !kept.has(line.toLowerCase()))
          kept.set(line.toLowerCase(), line);
      return [...kept.values()];
    })
    .refine((all) => all.length <= CRITERIA, `Use at most ${CRITERIA}.`)
    .refine(
      (all) => all.every((name) => name.length <= 40),
      "Use at most 40 characters for each.",
    ),
  maxMark: z.union(
    [
      z
        .string()
        .trim()
        .length(0)
        .transform(() => null),
      z.coerce.number().int().min(1).max(100).describe("mark"),
    ],
    "Enter a whole number from 1 to 100, or leave it empty for no marks.",
  ),
  /** Off unless the teacher chooses it. */
  showMarks: z
    .enum(["no", "yes"], "Choose one.")
    .default("no")
    .transform((choice) => choice === "yes"),
});
export type ActivityInput = z.input<typeof activitySchema>;

const FIELDS = {
  title: "title",
  type: "type",
  heldOn: "held_on",
  instructions: "instructions",
  mode: "mode",
  criteria: "criteria",
  maxMark: "max_mark",
  showMarks: "show_marks",
} as const;

export async function createActivity(
  access: Access,
  batchId: string,
  input: ActivityInput,
) {
  requirePermission(access, "activities.manage");
  const values = activitySchema.parse(input);
  if (!z.uuid().safeParse(batchId).success)
    throw new InputError("batchId", "Choose a batch.");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    if (!(await taughtBatches(scope, access)).has(batchId))
      throw new AccessError("not_found");
    const [row] = await scope.tx
      .insert(activities)
      .values({
        ...values,
        tenantId: scope.tenantId,
        batchId,
        createdByMembershipId: access.membershipId,
      })
      .returning({ id: activities.id });
    const id = row!.id;
    await followBatch(scope, await requireOwnActivity(scope, access, id));
    await recordActivity(scope, access, "created", id, Object.values(FIELDS));
    return id;
  });
}

const updateActivity = (
  { tenantId, tx }: TenantScope,
  id: string,
  values: Partial<typeof activities.$inferInsert>,
) =>
  tx
    .update(activities)
    .set(values)
    .where(and(eq(activities.tenantId, tenantId), eq(activities.id, id)));

const requireDayReached = (heldOn: string, field: string) => {
  if (heldOn > today())
    throw new InputError(
      field,
      "Its day has not come yet. Change the date first, because the date decides who is on the list.",
    );
};

export async function changeActivity(
  access: Access,
  id: string,
  input: ActivityInput,
) {
  requirePermission(access, "activities.manage");
  const values = activitySchema.parse(input);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const activity = await lockOpenActivity(scope, access, id);
    const changed = (Object.keys(FIELDS) as (keyof typeof FIELDS)[]).filter(
      (field) =>
        JSON.stringify(activity[field]) !== JSON.stringify(values[field]),
    );
    if (changed.length === 0) return;
    if (!isPlanned(activity)) requireDayReached(values.heldOn, "heldOn");
    const fixed = (["heldOn", "mode", "maxMark"] as const).find((field) =>
      changed.includes(field),
    );
    if (fixed && (await loadStates(scope, [id])).length > 0)
      throw new InputError(
        fixed,
        "There are notes already, so the day, who speaks and the highest mark stay as they are.",
      );
    await updateActivity(scope, id, values);
    if (changed.includes("mode") && values.mode === "individual") {
      const mine = and(
        eq(activityParticipants.tenantId, scope.tenantId),
        eq(activityParticipants.activityId, id),
      );
      await scope.tx
        .update(activityParticipants)
        .set({ groupId: null, presenter: false })
        .where(mine);
      await scope.tx
        .delete(activityGroups)
        .where(
          and(
            eq(activityGroups.tenantId, scope.tenantId),
            eq(activityGroups.activityId, id),
          ),
        );
    }
    if (changed.includes("heldOn"))
      await followBatch(scope, { ...activity, ...values });
    await recordActivity(
      scope,
      access,
      "changed",
      id,
      changed.map((field) => FIELDS[field]),
    );
  });
}

/** Where each status may go. Reopening a completed activity is allowed; going back to planning is not. */
const NEXT: Record<ActivityStatus, ActivityStatus[]> = {
  draft: ["ready", "in_progress"],
  ready: ["draft", "in_progress"],
  in_progress: ["completed"],
  completed: ["in_progress"],
};

export async function setActivityStatus(
  access: Access,
  id: string,
  status: ActivityStatus,
) {
  requirePermission(access, "activities.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const activity = await lockOpenActivity(scope, access, id);
    if (activity.status === status) return;
    if (!NEXT[activity.status].includes(status))
      throw new InputError("form", "That is not possible any more.");
    if (status === "in_progress" && isPlanned(activity)) {
      requireDayReached(activity.heldOn, "form");
      await followBatch(scope, activity);
      if ((await loadParticipants(scope, [id])).length === 0)
        throw new InputError(
          "form",
          "Nobody was in the batch on that day. Ask the Director to check the batch, or change the date.",
        );
    }
    await updateActivity(scope, id, { status });
    await recordActivity(scope, access, "status_changed", id, ["status"]);
  });
}

export async function archiveActivity(
  access: Access,
  id: string,
  archived: boolean,
) {
  requirePermission(access, "activities.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const activity = await lockActivity(scope, access, id);
    if (activity.archived === archived) return;
    await updateActivity(scope, id, {
      archivedAt: archived ? new Date() : null,
    });
    await recordActivity(scope, access, archived ? "archived" : "restored", id);
  });
}

/** Only while it has no notes. */
export async function deleteActivity(access: Access, id: string) {
  requirePermission(access, "activities.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const { tenantId, tx } = scope;
    await lockActivity(scope, access, id);
    if ((await loadStates(scope, [id])).length > 0)
      throw new InputError("form", "It has notes. Archive it instead.");
    await tx
      .delete(activityParticipants)
      .where(
        and(
          eq(activityParticipants.tenantId, tenantId),
          eq(activityParticipants.activityId, id),
        ),
      );
    await tx
      .delete(activityGroups)
      .where(
        and(
          eq(activityGroups.tenantId, tenantId),
          eq(activityGroups.activityId, id),
        ),
      );
    await tx
      .delete(activities)
      .where(and(eq(activities.tenantId, tenantId), eq(activities.id, id)));
    await recordActivity(scope, access, "deleted", id);
  });
}

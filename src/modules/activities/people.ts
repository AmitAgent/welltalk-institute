import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import { activityGroups, activityParticipants } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import { AccessError, requirePermission, type Access } from "@/modules/access";
import { loadPlaces } from "@/modules/batches";
import {
  loadGroups,
  loadParticipants,
  lockOpenActivity,
  recordActivity,
  type Activity,
} from "./records";

/** Before it starts, the list follows the batch in both directions. Afterwards nobody is taken off by themselves. */
export const isPlanned = ({ status }: Pick<Activity, "status">) =>
  status === "draft" || status === "ready";

/** Who is in the batch on the activity's day, compared with who is on its list. */
export async function compareWithBatch(
  scope: TenantScope,
  activity: Pick<Activity, "id" | "batchId" | "heldOn">,
) {
  const day = activity.heldOn;
  const enrolled = new Set(
    (await loadPlaces(scope, "student", (t) => eq(t.batchId, activity.batchId)))
      .filter(
        (place) =>
          !place.personRemoved &&
          place.startsOn <= day &&
          (!place.lastDay || place.lastDay >= day),
      )
      .map((place) => place.personId),
  );
  const listed = await loadParticipants(scope, [activity.id]);
  return {
    toAdd: [...enrolled].filter(
      (id) => !listed.some((person) => person.personId === id),
    ),
    toRemove: listed.filter((person) => !enrolled.has(person.personId)),
  };
}

/** Returns whether anything changed. The caller holds the activity. */
export async function followBatch(scope: TenantScope, activity: Activity) {
  const { tenantId, tx } = scope;
  const { toAdd, toRemove } = await compareWithBatch(scope, activity);
  if (toAdd.length > 0)
    await tx.insert(activityParticipants).values(
      toAdd.map((membershipId) => ({
        tenantId,
        activityId: activity.id,
        membershipId,
      })),
    );
  const removes = isPlanned(activity) && toRemove.length > 0;
  if (removes)
    await tx.delete(activityParticipants).where(
      and(
        eq(activityParticipants.tenantId, tenantId),
        inArray(
          activityParticipants.id,
          toRemove.map((person) => person.id),
        ),
      ),
    );
  return toAdd.length > 0 || removes;
}

export async function updateList(access: Access, id: string) {
  requirePermission(access, "activities.manage");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const activity = await lockOpenActivity(scope, access, id);
    if (await followBatch(scope, activity))
      await recordActivity(scope, access, "people_changed", id);
  });
}

const peopleSchema = z.object({
  /** `key` is the id of a group that exists, or any other word for a new one. */
  groups: z
    .array(
      z.object({
        key: z.string().min(1).max(60),
        name: z
          .string()
          .trim()
          .min(1, "Give every group a name.")
          .max(60, "Use at most 60 characters for a group's name."),
      }),
    )
    .max(30, "Use at most 30 groups."),
  people: z
    .array(
      z.object({
        id: z.uuid(),
        group: z.string().nullable(),
        presenter: z.boolean(),
        absent: z.boolean(),
      }),
    )
    .max(500),
});
export type PeopleInput = z.input<typeof peopleSchema>;

/** Groups, presenters and absences in one step. */
export async function savePeople(
  access: Access,
  id: string,
  input: PeopleInput,
) {
  requirePermission(access, "activities.manage");
  const { groups, people } = peopleSchema.parse(input);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const { tenantId, tx } = scope;
    const activity = await lockOpenActivity(scope, access, id);
    const before = await loadParticipants(scope, [id]);
    const oldGroups = await loadGroups(scope, id);
    if (activity.mode === "individual" && groups.length > 0)
      throw new InputError("form", "This activity has no groups.");
    const names = groups.map((group) => group.name.toLowerCase());
    if (new Set(names).size < names.length)
      throw new InputError("groups", "Two groups have the same name.");
    if (new Set(groups.map((g) => g.key)).size < groups.length)
      throw new AccessError("not_found");

    const idOf = new Map<string, string>();
    for (const [position, { key, name }] of groups.entries()) {
      const known = oldGroups.find((group) => group.id === key);
      if (known)
        await tx
          .update(activityGroups)
          .set({ name, position })
          .where(
            and(
              eq(activityGroups.tenantId, tenantId),
              eq(activityGroups.id, known.id),
            ),
          );
      const [made] = known
        ? [known]
        : await tx
            .insert(activityGroups)
            .values({ tenantId, activityId: id, name, position })
            .returning({ id: activityGroups.id });
      idOf.set(key, made!.id);
    }

    let changed = groups.some(
      ({ key, name }, i) =>
        oldGroups[i]?.id !== key || oldGroups[i]?.name !== name,
    );
    for (const person of people) {
      const old = before.find((p) => p.id === person.id);
      const groupId = person.group === null ? null : idOf.get(person.group);
      if (!old || groupId === undefined) throw new AccessError("not_found");
      const next = {
        groupId,
        absent: person.absent,
        // Nobody presents while absent.
        presenter:
          activity.mode === "group" && person.presenter && !person.absent,
      };
      if (
        old.groupId === next.groupId &&
        old.absent === next.absent &&
        old.presenter === next.presenter
      )
        continue;
      changed = true;
      await tx
        .update(activityParticipants)
        .set(next)
        .where(
          and(
            eq(activityParticipants.tenantId, tenantId),
            eq(activityParticipants.id, old.id),
          ),
        );
    }

    const gone = oldGroups.filter((group) => !idOf.has(group.id));
    if (gone.length > 0) {
      const ids = gone.map((group) => group.id);
      // Anyone not named in the request must not be left in a group that goes.
      await tx
        .update(activityParticipants)
        .set({ groupId: null })
        .where(
          and(
            eq(activityParticipants.tenantId, tenantId),
            inArray(activityParticipants.groupId, ids),
          ),
        );
      await tx
        .delete(activityGroups)
        .where(
          and(
            eq(activityGroups.tenantId, tenantId),
            inArray(activityGroups.id, ids),
          ),
        );
    }
    if (changed || gone.length > 0)
      await recordActivity(scope, access, "people_changed", id);
  });
}

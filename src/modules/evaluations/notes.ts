import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import { evaluationNotes, evaluations, memberships } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import type { NoteValue, SendResult, ServerNote } from "@/lib/note-outbox";
import {
  AccessError,
  can,
  requirePermission,
  type Access,
} from "@/modules/access";
import {
  isPlanned,
  loadGroups,
  loadParticipants,
  lockOpenActivity,
  requireOwnActivity,
  targetsOf,
  type Activity,
  type Target,
  type TargetKind,
} from "@/modules/activities/records";
import { writeAudit } from "@/modules/audit";

export type NoteVersion = NoteValue & {
  id: string;
  version: number;
  maxMark: number | null;
  /** Why it was corrected. Null for the original. */
  reason: string | null;
  by: string;
  at: Date;
};

const EMPTY: ServerNote = {
  evaluationId: null,
  revision: 0,
  version: 0,
  note: "",
  tags: [],
  mark: null,
};

const noteSchema = z.object({
  note: z.string().max(4000, "Use at most 4000 characters."),
  tags: z
    .array(z.string().trim().min(1).max(40))
    .max(20)
    .transform((tags) => [...new Set(tags)]),
  mark: z.number().int().min(0).nullable(),
});
const isEmpty = ({ note, tags, mark }: NoteValue) =>
  note.trim() === "" && tags.length === 0 && mark === null;
const same = (a: NoteValue, b: NoteValue) =>
  a.note === b.note &&
  a.mark === b.mark &&
  [...a.tags].sort().join("\n") === [...b.tags].sort().join("\n");

/** Every version of these notes, oldest first. The caller has checked permission. */
export async function loadNoteVersions(
  { tenantId, tx }: TenantScope,
  evaluationIds: string[],
): Promise<(NoteVersion & { evaluationId: string })[]> {
  if (evaluationIds.length === 0) return [];
  const rows = await tx
    .select({ note: evaluationNotes, by: memberships.name })
    .from(evaluationNotes)
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, evaluationNotes.tenantId),
        eq(memberships.id, evaluationNotes.writtenByMembershipId),
      ),
    )
    .where(
      and(
        eq(evaluationNotes.tenantId, tenantId),
        inArray(evaluationNotes.evaluationId, evaluationIds),
      ),
    )
    .orderBy(asc(evaluationNotes.version));
  return rows.map(({ note, by }) => ({
    id: note.id,
    evaluationId: note.evaluationId,
    version: note.version,
    note: note.note,
    tags: note.tags,
    mark: note.mark,
    maxMark: note.maxMark,
    reason: note.reason,
    by,
    at: note.createdAt,
  }));
}

const aboutIs = (kind: TargetKind, id: string) =>
  eq(kind === "person" ? evaluations.participantId : evaluations.groupId, id);

async function loadServerNotes(
  scope: TenantScope,
  activityId: string,
): Promise<Map<string, ServerNote>> {
  const { tenantId, tx } = scope;
  const rows = await tx
    .select()
    .from(evaluations)
    .where(
      and(
        eq(evaluations.tenantId, tenantId),
        eq(evaluations.activityId, activityId),
      ),
    );
  const versions = await loadNoteVersions(
    scope,
    rows.map((row) => row.id),
  );
  return new Map(
    rows.map((row) => {
      const last = versions.findLast((v) => v.evaluationId === row.id);
      const value: NoteValue = last ?? {
        note: row.draftNote ?? "",
        tags: row.draftTags,
        mark: row.draftMark,
      };
      return [
        (row.participantId ?? row.groupId)!,
        {
          evaluationId: row.id,
          revision: row.revision,
          version: last?.version ?? 0,
          note: value.note,
          tags: value.tags,
          mark: value.mark,
        },
      ];
    }),
  );
}

export type NoteTarget = Target & { saved: ServerNote };

/** Everything the note screen needs at once, so going to the next student does not wait for the network. */
export async function readNotes(
  access: Access,
  activityId: string,
): Promise<Activity & { targets: NoteTarget[] }> {
  if (!can(access, "activities.manage")) throw new AccessError("not_found");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const activity = await requireOwnActivity(scope, access, activityId);
    // Before the start the list can still change, so nothing is written about anyone yet.
    if (activity.archived || isPlanned(activity))
      throw new AccessError("not_found");
    const saved = await loadServerNotes(scope, activityId);
    const targets = targetsOf({
      ...activity,
      groups: await loadGroups(scope, [activityId]),
      people: await loadParticipants(scope, [activityId]),
    });
    return {
      ...activity,
      targets: targets.map((target) => ({
        ...target,
        saved: saved.get(target.id) ?? EMPTY,
      })),
    };
  });
}

export type NoteAbout = {
  activityId: string;
  kind: TargetKind;
  targetId: string;
};

/** Checks everything a change to a note needs, and holds the activity until it is done. */
async function openNote(
  scope: TenantScope,
  access: Access,
  { activityId, kind, targetId }: NoteAbout,
) {
  const activity = await lockOpenActivity(scope, access, activityId);
  if (isPlanned(activity))
    throw new InputError("form", "Start the activity before writing notes.");
  const target = targetsOf({
    ...activity,
    groups: await loadGroups(scope, [activityId]),
    people: await loadParticipants(scope, [activityId]),
  }).find((t) => t.kind === kind && t.id === targetId);
  if (!target) throw new AccessError("not_found");
  const saved = (await loadServerNotes(scope, activityId)).get(targetId);
  return { activity, saved: saved ?? EMPTY };
}

function checkMark(activity: Activity, mark: number | null) {
  if (mark === null) return;
  if (activity.maxMark === null)
    throw new InputError("mark", "This activity has no marks.");
  if (mark > activity.maxMark)
    throw new InputError("mark", `The highest mark is ${activity.maxMark}.`);
}

/**
 * Saves what was typed. With `finish` it becomes the original note, which nobody can change afterwards.
 * `base` is the revision the device started from. When someone else saved in between, nothing is written and both
 * notes are shown. Sending the same words twice is fine: the answer to the first try may have been lost on the way.
 */
export async function saveNote(
  access: Access,
  about: NoteAbout,
  input: NoteValue,
  { base, finish, writer }: { base: number; finish: boolean; writer?: string },
): Promise<SendResult> {
  // A window that stayed open after someone else signed in still sends by itself, but never in that person's name.
  if (writer !== undefined && writer !== access.membershipId)
    return { ok: false, signedOut: true };
  requirePermission(access, "activities.manage");
  const typed = noteSchema.parse(input);
  // While someone types, a space at the end is not a mistake.
  const value = finish ? { ...typed, note: typed.note.trim() } : typed;
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const { tenantId, tx } = scope;
    const { activity, saved } = await openNote(scope, access, about);
    checkMark(activity, value.mark);
    if (finish && isEmpty(value))
      throw new InputError("form", "Write a note, tap a word or give a mark.");
    if (same(saved, value) && (saved.version > 0 || !finish))
      return { ok: true, saved };
    // Words that are there already are no conflict, whatever the device has heard of them.
    if (saved.version > 0 || (saved.revision !== base && !same(saved, value)))
      return { ok: false, theirs: saved };

    let evaluationId = saved.evaluationId;
    if (!evaluationId) {
      const [row] = await tx
        .insert(evaluations)
        .values({
          tenantId,
          activityId: activity.id,
          [about.kind === "person" ? "participantId" : "groupId"]:
            about.targetId,
        })
        .returning({ id: evaluations.id });
      evaluationId = row!.id;
    }
    const revision = saved.revision + 1;
    await tx
      .update(evaluations)
      .set({
        revision,
        // The original lives in evaluation_notes from now on.
        draftNote: finish ? null : value.note,
        draftTags: finish ? [] : value.tags,
        draftMark: finish ? null : value.mark,
        draftSavedAt: finish ? null : new Date(),
      })
      .where(
        and(
          eq(evaluations.tenantId, tenantId),
          aboutIs(about.kind, about.targetId),
        ),
      );
    if (finish) {
      await tx.insert(evaluationNotes).values({
        ...value,
        tenantId,
        evaluationId,
        version: 1,
        maxMark: activity.maxMark,
        writtenByMembershipId: access.membershipId,
      });
      await recordNote(scope, access, "saved", evaluationId, value);
    }
    return {
      ok: true,
      saved: { ...value, evaluationId, revision, version: finish ? 1 : 0 },
    };
  });
}

const recordNote = (
  scope: TenantScope,
  access: Access,
  change: "saved" | "corrected",
  id: string,
  { note, tags, mark }: NoteValue,
) =>
  writeAudit(scope, {
    actorMembershipId: access.membershipId,
    action: `note.${change}`,
    resourceType: "evaluation",
    resourceId: id,
    changedFields: [
      ...(note ? ["note"] : []),
      ...(tags.length > 0 ? ["tags"] : []),
      ...(mark === null ? [] : ["mark"]),
    ],
  });

const reasonSchema = z
  .string()
  .trim()
  .min(1, "Say why you are correcting it.")
  .max(300, "Use at most 300 characters.");

/** A new version. The original and every earlier correction stay as they were. */
export async function correctNote(
  access: Access,
  about: NoteAbout,
  input: NoteValue,
  { base, reason }: { base: number; reason: string },
): Promise<SendResult> {
  requirePermission(access, "activities.manage");
  const typed = noteSchema.parse(input);
  const value = { ...typed, note: typed.note.trim() };
  const why = z.object({ reason: reasonSchema }).parse({ reason }).reason;
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const { tenantId, tx } = scope;
    const { activity, saved } = await openNote(scope, access, about);
    if (saved.version === 0 || !saved.evaluationId)
      throw new InputError("form", "There is no saved note to correct yet.");
    checkMark(activity, value.mark);
    if (isEmpty(value))
      throw new InputError("form", "Write a note, tap a word or give a mark.");
    if (saved.revision !== base) return { ok: false, theirs: saved };
    if (same(saved, value))
      throw new InputError("form", "Nothing is different from the saved note.");
    const evaluationId = saved.evaluationId;
    const [revision, version] = [saved.revision + 1, saved.version + 1];
    await tx
      .update(evaluations)
      .set({ revision })
      .where(
        and(
          eq(evaluations.tenantId, tenantId),
          eq(evaluations.id, evaluationId),
        ),
      );
    await tx.insert(evaluationNotes).values({
      ...value,
      tenantId,
      evaluationId,
      version,
      reason: why,
      maxMark: activity.maxMark,
      writtenByMembershipId: access.membershipId,
    });
    await recordNote(scope, access, "corrected", evaluationId, value);
    return {
      ok: true,
      saved: { ...value, evaluationId, revision, version },
    };
  });
}

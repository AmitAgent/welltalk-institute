import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  announcementOpenings,
  announcements,
  announcementVersions,
  batches,
  membershipRoles,
  memberships,
} from "@/db/schema";
import type { Day } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import { today } from "@/lib/today";
import {
  AccessError,
  can,
  requirePermission,
  type Access,
} from "@/modules/access";
import { taughtBatches } from "@/modules/activities/records";
import { writeAudit } from "@/modules/audit";
import { loadPlaces } from "@/modules/batches/places";

export type AnnouncementVersion = {
  id: string;
  version: number;
  title: string;
  text: string;
  lastDay: Day | null;
  by: string;
  at: Date;
};
type Row = {
  id: string;
  /** Null for everyone. */
  batchId: string | null;
  batchName: string | null;
  writerId: string;
  takenDown: boolean;
  /** Oldest first. */
  versions: AnnouncementVersion[];
};
/** What a reader sees: the newest words only. */
export type OwnAnnouncement = {
  id: string;
  versionId: string;
  batchName: string | null;
  title: string;
  text: string;
  by: string;
  /** When it was published, not when it was corrected. */
  at: Date;
  correctedAt: Date | null;
  opened: boolean;
};
export type ManagedAnnouncement = {
  id: string;
  batchId: string | null;
  batchName: string | null;
  versions: AnnouncementVersion[];
  /** "ended": its last day has passed. */
  state: "shown" | "ended" | "taken_down";
  /** How many of the people it is for have opened the newest version. Never who. */
  opened: number;
  audience: number;
};
export type Audience = { students: number; teachers: number; others: number };

const newest = (row: Row) => row.versions.at(-1)!;
const isShown = (row: Row, day: Day) =>
  !row.takenDown && (newest(row).lastDay ?? day) >= day;

async function loadRows(
  { tenantId, tx }: TenantScope,
  where?: Parameters<typeof and>[0],
): Promise<Row[]> {
  const rows = await tx
    .select({ one: announcements, batchName: batches.name })
    .from(announcements)
    .leftJoin(
      batches,
      and(
        eq(batches.tenantId, announcements.tenantId),
        eq(batches.id, announcements.batchId),
      ),
    )
    .where(and(eq(announcements.tenantId, tenantId), where))
    .orderBy(desc(announcements.createdAt));
  if (rows.length === 0) return [];
  const versions = await tx
    .select({ version: announcementVersions, by: memberships.name })
    .from(announcementVersions)
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, announcementVersions.tenantId),
        eq(memberships.id, announcementVersions.writtenByMembershipId),
      ),
    )
    .where(
      and(
        eq(announcementVersions.tenantId, tenantId),
        inArray(
          announcementVersions.announcementId,
          rows.map(({ one }) => one.id),
        ),
      ),
    )
    .orderBy(asc(announcementVersions.version));
  return rows.map(({ one, batchName }) => ({
    id: one.id,
    batchId: one.batchId,
    batchName,
    writerId: one.writtenByMembershipId,
    takenDown: one.takenDownAt !== null,
    versions: versions
      .filter(({ version }) => version.announcementId === one.id)
      .map(({ version, by }) => ({
        id: version.id,
        version: version.version,
        title: version.title,
        text: version.text,
        lastDay: version.lastDay,
        by,
        at: version.createdAt,
      })),
  }));
}

/** The open batches this person is in today, as a student or as a teacher. */
async function batchesOf(scope: TenantScope, access: Access) {
  const places = [];
  for (const kind of ["student", "teacher"] as const)
    places.push(
      ...(await loadPlaces(scope, kind, (t) =>
        eq(t.membershipId, access.membershipId),
      )),
    );
  return [
    ...new Set(
      places
        .filter((place) => place.when === "now" && !place.batchArchived)
        .map((place) => place.batchId),
    ),
  ];
}

/** Everyone it reaches today, without the person who writes it. */
async function audienceOf(
  scope: TenantScope,
  batchId: string | null,
  writerId: string,
): Promise<{ id: string; role: "student" | "teacher" | "other" }[]> {
  const { tenantId, tx } = scope;
  const found = new Map<string, "student" | "teacher" | "other">();
  if (batchId) {
    for (const kind of ["student", "teacher"] as const)
      for (const place of await loadPlaces(scope, kind, (t) =>
        eq(t.batchId, batchId),
      ))
        if (place.when === "now" && !place.personRemoved)
          found.set(place.personId, kind);
  } else {
    const rows = await tx
      .select({ id: memberships.id, role: membershipRoles.role })
      .from(memberships)
      .innerJoin(
        membershipRoles,
        and(
          eq(membershipRoles.tenantId, memberships.tenantId),
          eq(membershipRoles.membershipId, memberships.id),
        ),
      )
      .where(
        and(eq(memberships.tenantId, tenantId), isNull(memberships.endedAt)),
      );
    // Someone with several roles is counted once: as a teacher, then as a student.
    for (const wanted of ["other", "student", "teacher"] as const)
      for (const { id, role } of rows)
        if ((role === "director" ? "other" : role) === wanted)
          found.set(id, wanted);
  }
  found.delete(writerId);
  return [...found].map(([id, role]) => ({ id, role }));
}

/** What this person is meant to read now, newest first. Their own announcements are not news to them. */
export async function listAnnouncements(
  access: Access,
): Promise<OwnAnnouncement[]> {
  requirePermission(access, "announcements.read");
  return getDatabase().withTenant(access.tenantId, (scope) =>
    loadOwn(scope, access),
  );
}

async function loadOwn(
  scope: TenantScope,
  access: Access,
): Promise<OwnAnnouncement[]> {
  const { tenantId, tx } = scope;
  const batchIds = await batchesOf(scope, access);
  const day = today();
  const rows = (
    await loadRows(
      scope,
      and(
        isNull(announcements.takenDownAt),
        or(
          isNull(announcements.batchId),
          batchIds.length > 0
            ? inArray(announcements.batchId, batchIds)
            : undefined,
        ),
      ),
    )
  ).filter((row) => row.writerId !== access.membershipId && isShown(row, day));
  if (rows.length === 0) return [];
  const opened = await tx
    .select({ versionId: announcementOpenings.versionId })
    .from(announcementOpenings)
    .where(
      and(
        eq(announcementOpenings.tenantId, tenantId),
        eq(announcementOpenings.membershipId, access.membershipId),
      ),
    );
  return rows.map((row) => {
    const last = newest(row);
    const first = row.versions[0]!;
    return {
      id: row.id,
      versionId: last.id,
      batchName: row.batchName,
      title: last.title,
      text: last.text,
      by: last.by,
      at: first.at,
      correctedAt: last.version > 1 ? last.at : null,
      opened: opened.some((one) => one.versionId === last.id),
    };
  });
}

/**
 * What this person may change. A Director: every one. A teacher: what they wrote themselves, for as long as they teach
 * that batch.
 */
async function loadManaged(
  scope: TenantScope,
  access: Access,
  id?: string,
): Promise<Row[]> {
  if (!can(access, "announcements.write")) return [];
  const one = id ? eq(announcements.id, id) : undefined;
  if (can(access, "announcements.write_everyone")) return loadRows(scope, one);
  const taught = [...(await taughtBatches(scope, access)).keys()];
  if (taught.length === 0) return [];
  return loadRows(
    scope,
    and(
      one,
      eq(announcements.writtenByMembershipId, access.membershipId),
      inArray(announcements.batchId, taught),
    ),
  );
}

async function describe(
  scope: TenantScope,
  row: Row,
): Promise<ManagedAnnouncement> {
  const { tenantId, tx } = scope;
  const audience = await audienceOf(scope, row.batchId, row.writerId);
  const openings = await tx
    .select({ membershipId: announcementOpenings.membershipId })
    .from(announcementOpenings)
    .where(
      and(
        eq(announcementOpenings.tenantId, tenantId),
        eq(announcementOpenings.versionId, newest(row).id),
      ),
    );
  return {
    id: row.id,
    batchId: row.batchId,
    batchName: row.batchName,
    versions: row.versions,
    state: row.takenDown
      ? "taken_down"
      : isShown(row, today())
        ? "shown"
        : "ended",
    opened: audience.filter((person) =>
      openings.some((one) => one.membershipId === person.id),
    ).length,
    audience: audience.length,
  };
}

export async function listManaged(
  access: Access,
): Promise<ManagedAnnouncement[]> {
  requirePermission(access, "announcements.write");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const found = [];
    for (const row of await loadManaged(scope, access))
      found.push(await describe(scope, row));
    return found;
  });
}

const checkId = (id: string) => {
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
};

/** `own` for a reader, `managed` for someone who may change it. A Director can be both. */
export async function readAnnouncement(
  access: Access,
  id: string,
): Promise<{
  own: OwnAnnouncement | null;
  managed: ManagedAnnouncement | null;
}> {
  if (!can(access, "announcements.read")) throw new AccessError("not_found");
  checkId(id);
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const own = (await loadOwn(scope, access)).find((one) => one.id === id);
    const [row] = await loadManaged(scope, access, id);
    if (!own && !row) throw new AccessError("not_found");
    return {
      own: own ?? null,
      managed: row ? await describe(scope, row) : null,
    };
  });
}

/** Counts only for someone it is for, and only the version that was on their screen. */
export async function markAnnouncementOpened(
  access: Access,
  versionId: string,
) {
  requirePermission(access, "announcements.read");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const own = (await loadOwn(scope, access)).find(
      (one) => one.versionId === versionId && !one.opened,
    );
    if (!own) return;
    await scope.tx
      .insert(announcementOpenings)
      .values({
        tenantId: scope.tenantId,
        versionId,
        membershipId: access.membershipId,
      })
      .onConflictDoNothing();
  });
}

/** Where this person may write: the batches, and whether to everyone. */
export async function readPlacesToWrite(
  access: Access,
): Promise<{ everyone: boolean; batches: { id: string; name: string }[] }> {
  requirePermission(access, "announcements.write");
  return getDatabase().withTenant(access.tenantId, (scope) =>
    placesToWrite(scope, access),
  );
}
async function placesToWrite(scope: TenantScope, access: Access) {
  const { tenantId, tx } = scope;
  if (!can(access, "announcements.write_everyone"))
    return {
      everyone: false,
      batches: [...(await taughtBatches(scope, access))].map(([id, name]) => ({
        id,
        name,
      })),
    };
  return {
    everyone: true,
    batches: await tx
      .select({ id: batches.id, name: batches.name })
      .from(batches)
      .where(and(eq(batches.tenantId, tenantId), isNull(batches.archivedAt)))
      .orderBy(asc(batches.name)),
  };
}

const wordsSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Enter a title.")
    .max(120, "Use at most 120 characters."),
  text: z
    .string()
    .trim()
    .min(1, "Write the announcement.")
    .max(2000, "Use at most 2000 characters.")
    .transform((text) => text.replace(/\r\n?/g, "\n")),
  lastDay: z.union([z.literal(""), z.iso.date("Enter a day.")]),
});
const newSchema = wordsSchema.extend({
  /** "everyone" or a batch. */
  to: z.union([z.literal("everyone"), z.uuid()], "Choose who it is for."),
});
export type AnnouncementWords = z.input<typeof wordsSchema>;
export type NewAnnouncement = z.input<typeof newSchema>;

const checkDay = ({ lastDay }: { lastDay: string }) => {
  if (lastDay && lastDay < today())
    throw new InputError("lastDay", "This day has passed.");
};

/** Where it goes, or a refusal. Asked again when it is published, because an assignment can end in between. */
async function requirePlace(scope: TenantScope, access: Access, to: string) {
  const places = await placesToWrite(scope, access);
  if (to === "everyone") {
    if (!places.everyone) throw new AccessError("forbidden");
    return { batchId: null, name: null };
  }
  const batch = places.batches.find((one) => one.id === to);
  if (!batch) throw new AccessError("not_found");
  return { batchId: batch.id, name: batch.name };
}

export type Preview = {
  batchName: string | null;
  title: string;
  text: string;
  lastDay: Day | null;
  audience: Audience;
};
const countRoles = (
  people: Awaited<ReturnType<typeof audienceOf>>,
): Audience => {
  const of = (role: string) => people.filter((one) => one.role === role).length;
  return {
    students: of("student"),
    teachers: of("teacher"),
    others: of("other"),
  };
};

/** Checks everything that publishing checks, and saves nothing. */
export async function previewAnnouncement(
  access: Access,
  input: NewAnnouncement,
): Promise<Preview> {
  requirePermission(access, "announcements.write");
  const { to, ...words } = newSchema.parse(input);
  checkDay(words);
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const { batchId, name } = await requirePlace(scope, access, to);
    return {
      batchName: name,
      title: words.title,
      text: words.text,
      lastDay: words.lastDay || null,
      audience: countRoles(
        await audienceOf(scope, batchId, access.membershipId),
      ),
    };
  });
}

const record = (
  scope: TenantScope,
  access: Access,
  change: "published" | "corrected" | "taken_down",
  id: string,
) =>
  writeAudit(scope, {
    actorMembershipId: access.membershipId,
    action: `announcement.${change}`,
    resourceType: "announcement",
    resourceId: id,
  });

/** The browser chose the id, so a second press or a repeated request changes nothing. */
export async function publishAnnouncement(
  access: Access,
  id: string,
  input: NewAnnouncement,
) {
  requirePermission(access, "announcements.write");
  checkId(id);
  const { to, ...words } = newSchema.parse(input);
  checkDay(words);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const { batchId } = await requirePlace(scope, access, to);
    const { tenantId, tx } = scope;
    const added = await tx
      .insert(announcements)
      .values({
        id,
        tenantId,
        batchId,
        writtenByMembershipId: access.membershipId,
      })
      .onConflictDoNothing()
      .returning({ id: announcements.id });
    if (added.length === 0) {
      // Theirs, from the first press. Anything else is not theirs to know about.
      const [row] = await loadManaged(scope, access, id);
      if (!row) throw new AccessError("not_found");
      const first = row.versions[0]!;
      if (
        first.title !== words.title ||
        first.text !== words.text ||
        first.lastDay !== (words.lastDay || null) ||
        row.batchId !== batchId
      )
        throw new InputError(
          "form",
          "Your first press had arrived, so the earlier words are published. Open the announcement to correct it.",
        );
      return;
    }
    await tx.insert(announcementVersions).values({
      tenantId,
      announcementId: id,
      version: 1,
      title: words.title,
      text: words.text,
      lastDay: words.lastDay || null,
      writtenByMembershipId: access.membershipId,
    });
    await record(scope, access, "published", id);
  });
}

/** Holds the announcement, so two corrections cannot cross. */
async function lockManaged(scope: TenantScope, access: Access, id: string) {
  await scope.tx
    .select({ id: announcements.id })
    .from(announcements)
    .where(
      and(eq(announcements.tenantId, scope.tenantId), eq(announcements.id, id)),
    )
    .for("update");
  const [row] = await loadManaged(scope, access, id);
  if (!row) throw new AccessError("not_found");
  return row;
}

/** Adds a version. The earlier one stays readable for those who may change it. */
export async function correctAnnouncement(
  access: Access,
  id: string,
  input: AnnouncementWords & { seen: number },
) {
  requirePermission(access, "announcements.write");
  checkId(id);
  const words = wordsSchema.parse(input);
  checkDay(words);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    const row = await lockManaged(scope, access, id);
    if (row.takenDown)
      throw new InputError("form", "It was taken down. Write a new one.");
    const last = newest(row);
    const lastDay = words.lastDay || null;
    if (
      last.title === words.title &&
      last.text === words.text &&
      last.lastDay === lastDay
    )
      return;
    if (last.version !== input.seen)
      throw new InputError(
        "form",
        "Someone corrected it meanwhile. Copy your words, then open the page again.",
      );
    await scope.tx.insert(announcementVersions).values({
      tenantId: scope.tenantId,
      announcementId: id,
      version: last.version + 1,
      title: words.title,
      text: words.text,
      lastDay,
      writtenByMembershipId: access.membershipId,
    });
    await record(scope, access, "corrected", id);
  });
}

/** It disappears for its readers at once. It cannot come back: a new one says when it was written. */
export async function takeDownAnnouncement(access: Access, id: string) {
  requirePermission(access, "announcements.write");
  checkId(id);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    if ((await lockManaged(scope, access, id)).takenDown) return;
    await scope.tx
      .update(announcements)
      .set({
        takenDownAt: new Date(),
        takenDownByMembershipId: access.membershipId,
      })
      .where(
        and(
          eq(announcements.tenantId, scope.tenantId),
          eq(announcements.id, id),
        ),
      );
    await record(scope, access, "taken_down", id);
  });
}

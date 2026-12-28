import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { getDatabase } from "@/db";
import {
  activities,
  activityGroups,
  activityParticipants,
  auditLogs,
  batchEnrollments,
  batches,
  courses,
  evaluations,
  memberships,
  teacherAssignments,
  tenants,
} from "@/db/schema";
import { AccessError, requirePermission, type Access } from "@/modules/access";

export const ACTIVITY_PAGE = 50;

export type Activity = {
  id: string;
  at: Date;
  /** Null when a script on the server did it. */
  actor: string | null;
  action: string;
  /** The person, batch or course it was about, by the name it has now. */
  about: string;
  changedFields: string[];
};

/** Newest first. The log itself holds only ids; names are looked up here, for the Director who asks. */
export async function listActivity(
  access: Access,
  before?: string,
): Promise<{ entries: Activity[]; next: string | null }> {
  requirePermission(access, "activity.read");
  if (before !== undefined && !z.uuid().safeParse(before).success)
    throw new AccessError("not_found");
  return getDatabase().withTenant(access.tenantId, async ({ tenantId, tx }) => {
    const position = sql`(${auditLogs.createdAt}, ${auditLogs.id})`;
    const rows = await tx
      .select()
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.tenantId, tenantId),
          // Compared inside the database, whose times are finer than JavaScript's.
          before
            ? lt(
                position,
                sql`(select a.created_at, a.id from audit_logs a where a.id = ${before})`,
              )
            : undefined,
        ),
      )
      .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
      .limit(ACTIVITY_PAGE + 1);
    const shown = rows.slice(0, ACTIVITY_PAGE);

    const ids = [
      ...new Set(
        shown.flatMap((row) => [
          row.resourceId,
          ...(row.actorMembershipId ? [row.actorMembershipId] : []),
        ]),
      ),
    ];
    const names = new Map<string, string>();
    if (ids.length > 0) {
      for (const table of [memberships, courses, batches])
        for (const { id, name } of await tx
          .select({ id: table.id, name: table.name })
          .from(table)
          .where(and(eq(table.tenantId, tenantId), inArray(table.id, ids))))
          names.set(id, name);
      for (const { id, title } of await tx
        .select({ id: activities.id, title: activities.title })
        .from(activities)
        .where(
          and(eq(activities.tenantId, tenantId), inArray(activities.id, ids)),
        ))
        names.set(id, title);
      for (const row of await tx
        .select({
          id: evaluations.id,
          title: activities.title,
          person: memberships.name,
          group: activityGroups.name,
        })
        .from(evaluations)
        .innerJoin(
          activities,
          and(
            eq(activities.tenantId, evaluations.tenantId),
            eq(activities.id, evaluations.activityId),
          ),
        )
        .leftJoin(
          activityGroups,
          and(
            eq(activityGroups.tenantId, evaluations.tenantId),
            eq(activityGroups.id, evaluations.groupId),
          ),
        )
        .leftJoin(
          activityParticipants,
          and(
            eq(activityParticipants.tenantId, evaluations.tenantId),
            eq(activityParticipants.id, evaluations.participantId),
          ),
        )
        .leftJoin(
          memberships,
          and(
            eq(memberships.tenantId, activityParticipants.tenantId),
            eq(memberships.id, activityParticipants.membershipId),
          ),
        )
        .where(
          and(eq(evaluations.tenantId, tenantId), inArray(evaluations.id, ids)),
        ))
        names.set(row.id, `${row.person ?? row.group}, ${row.title}`);
      const [institute] = await tx.select().from(tenants);
      names.set(tenantId, institute!.name);
      for (const table of [teacherAssignments, batchEnrollments])
        for (const { id, person, batch } of await tx
          .select({
            id: table.id,
            person: memberships.name,
            batch: batches.name,
          })
          .from(table)
          .innerJoin(
            memberships,
            and(
              eq(memberships.tenantId, table.tenantId),
              eq(memberships.id, table.membershipId),
            ),
          )
          .innerJoin(
            batches,
            and(
              eq(batches.tenantId, table.tenantId),
              eq(batches.id, table.batchId),
            ),
          )
          .where(and(eq(table.tenantId, tenantId), inArray(table.id, ids))))
          names.set(id, `${person}, ${batch}`);
    }
    return {
      entries: shown.map((row) => ({
        id: row.id,
        at: row.createdAt,
        actor: row.actorMembershipId
          ? (names.get(row.actorMembershipId) ?? "Unknown")
          : null,
        action: row.action,
        about:
          names.get(row.resourceId) ??
          (row.resourceType === "activity" ? "A deleted activity" : "Unknown"),
        changedFields: row.changedFields,
      })),
      next: rows.length > ACTIVITY_PAGE ? shown.at(-1)!.id : null,
    };
  });
}

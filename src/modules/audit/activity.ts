import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import { getDatabase } from "@/db";
import {
  activities,
  activityGroups,
  activityParticipants,
  announcementVersions,
  auditLogs,
  batchEnrollments,
  batches,
  courses,
  evaluations,
  learningResources,
  memberships,
  oralQuestions,
  practiceTasks,
  questions,
  quizzes,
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
  /** Only these actions, and at most this many. */
  {
    actions,
    limit = ACTIVITY_PAGE,
  }: { actions?: string[]; limit?: number } = {},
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
          actions ? inArray(auditLogs.action, actions) : undefined,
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
      .limit(limit + 1);
    const shown = rows.slice(0, limit);

    const ids = [
      ...new Set(
        shown.flatMap((row) => [
          row.resourceId,
          ...(row.actorMembershipId ? [row.actorMembershipId] : []),
        ]),
      ),
    ];
    const names = new Map<string, string>();
    // A page of the log is mostly about two or three kinds of things, so the search ends when every id has its name.
    const lookups = [
      async () => {
        for (const table of [memberships, courses, batches])
          for (const { id, name } of await tx
            .select({ id: table.id, name: table.name })
            .from(table)
            .where(and(eq(table.tenantId, tenantId), inArray(table.id, ids))))
            names.set(id, name);
      },
      async () => {
        for (const table of [
          activities,
          quizzes,
          practiceTasks,
          learningResources,
        ])
          for (const { id, title } of await tx
            .select({ id: table.id, title: table.title })
            .from(table)
            .where(and(eq(table.tenantId, tenantId), inArray(table.id, ids))))
            names.set(id, title);
      },
      async () => {
        for (const { id, title } of await tx
          .select({
            id: announcementVersions.announcementId,
            title: announcementVersions.title,
          })
          .from(announcementVersions)
          .where(
            and(
              eq(announcementVersions.tenantId, tenantId),
              inArray(announcementVersions.announcementId, ids),
            ),
          )
          .orderBy(announcementVersions.version))
          names.set(id, title);
      },
      async () => {
        // The question itself could hold an answer, so only its topic is named.
        for (const { id, topic } of await tx
          .select({ id: questions.id, topic: questions.topic })
          .from(questions)
          .where(
            and(eq(questions.tenantId, tenantId), inArray(questions.id, ids)),
          ))
          names.set(id, topic);
      },
      async () => {
        for (const { id, person, batch } of await tx
          .select({
            id: oralQuestions.id,
            person: memberships.name,
            batch: batches.name,
          })
          .from(oralQuestions)
          .innerJoin(
            memberships,
            and(
              eq(memberships.tenantId, oralQuestions.tenantId),
              eq(memberships.id, oralQuestions.membershipId),
            ),
          )
          .innerJoin(
            batches,
            and(
              eq(batches.tenantId, oralQuestions.tenantId),
              eq(batches.id, oralQuestions.batchId),
            ),
          )
          .where(
            and(
              eq(oralQuestions.tenantId, tenantId),
              inArray(oralQuestions.id, ids),
            ),
          ))
          names.set(id, `${person}, ${batch}`);
      },
      async () => {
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
            and(
              eq(evaluations.tenantId, tenantId),
              inArray(evaluations.id, ids),
            ),
          ))
          names.set(row.id, `${row.person ?? row.group}, ${row.title}`);
      },
      async () => {
        const [institute] = await tx.select().from(tenants);
        names.set(tenantId, institute!.name);
      },
      async () => {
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
      },
    ];
    for (const lookUp of lookups) {
      if (ids.every((id) => names.has(id))) break;
      await lookUp();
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
      next: rows.length > limit ? shown.at(-1)!.id : null,
    };
  });
}

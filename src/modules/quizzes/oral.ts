import { and, desc, eq, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { getDatabase } from "@/db";
import { memberships, oralQuestions, RESULTS, type Result } from "@/db/schema";
import { InputError } from "@/lib/input-error";
import { today } from "@/lib/today";
import { AccessError, requirePermission, type Access } from "@/modules/access";
import { taughtBatches } from "@/modules/activities/records";
import { writeAudit } from "@/modules/audit";
import { loadPlaces } from "@/modules/batches";

/** Questions a teacher asked one student in class. For teachers only, and never part of a quiz result. */
export type OralQuestion = {
  id: string;
  studentId: string;
  studentName: string;
  askedOn: string;
  topic: string;
  question: string;
  result: Result;
  askedBy: string;
  withdrawnReason: string | null;
};

export async function listOral(
  access: Access,
  batchId: string,
): Promise<OralQuestion[]> {
  requirePermission(access, "quizzes.manage");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    if (!(await taughtBatches(scope, access)).has(batchId))
      throw new AccessError("not_found");
    const teacher = alias(memberships, "teacher");
    const rows = await scope.tx
      .select({
        oral: oralQuestions,
        studentName: memberships.name,
        askedBy: teacher.name,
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
        teacher,
        and(
          eq(teacher.tenantId, oralQuestions.tenantId),
          eq(teacher.id, oralQuestions.askedByMembershipId),
        ),
      )
      .where(
        and(
          eq(oralQuestions.tenantId, scope.tenantId),
          eq(oralQuestions.batchId, batchId),
        ),
      )
      .orderBy(desc(oralQuestions.askedOn), desc(oralQuestions.createdAt));
    return rows.map(({ oral, studentName, askedBy }) => ({
      id: oral.id,
      studentId: oral.membershipId,
      studentName,
      askedOn: oral.askedOn,
      topic: oral.topic,
      question: oral.question,
      result: oral.result,
      askedBy,
      withdrawnReason: oral.withdrawnReason,
    }));
  });
}

const oralSchema = z.object({
  studentId: z.uuid("Choose a student."),
  topic: z
    .string()
    .trim()
    .min(1, "Enter the topic.")
    .max(80, "Use at most 80 characters."),
  question: z.string().trim().max(500, "Use at most 500 characters."),
  result: z.enum(RESULTS, "Choose one."),
});
export type OralInput = z.input<typeof oralSchema>;

export async function addOral(
  access: Access,
  batchId: string,
  input: OralInput,
) {
  requirePermission(access, "quizzes.manage");
  const { studentId, ...values } = oralSchema.parse(input);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    if (!(await taughtBatches(scope, access)).has(batchId))
      throw new AccessError("not_found");
    const students = await loadPlaces(scope, "student", (t) =>
      eq(t.batchId, batchId),
    );
    if (
      !students.some(
        (place) =>
          place.personId === studentId &&
          place.when === "now" &&
          !place.personRemoved,
      )
    )
      throw new InputError("studentId", "Choose a student.");
    const [row] = await scope.tx
      .insert(oralQuestions)
      .values({
        ...values,
        tenantId: scope.tenantId,
        batchId,
        membershipId: studentId,
        askedOn: today(),
        askedByMembershipId: access.membershipId,
      })
      .returning({ id: oralQuestions.id });
    await writeAudit(scope, {
      actorMembershipId: access.membershipId,
      action: "oral_question.recorded",
      resourceType: "oral_question",
      resourceId: row!.id,
    });
  });
}

/** For a mistake. The record stays, struck out. */
export async function withdrawOral(
  access: Access,
  batchId: string,
  id: string,
  reason: string,
) {
  requirePermission(access, "quizzes.manage");
  const why = reason.trim();
  if (!why || why.length > 300)
    throw new InputError("reason", "Write why, in at most 300 characters.");
  if (!z.uuid().safeParse(id).success) throw new AccessError("not_found");
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    if (!(await taughtBatches(scope, access)).has(batchId))
      throw new AccessError("not_found");
    const changed = await scope.tx
      .update(oralQuestions)
      .set({ withdrawnAt: new Date(), withdrawnReason: why })
      .where(
        and(
          eq(oralQuestions.tenantId, scope.tenantId),
          eq(oralQuestions.id, id),
          eq(oralQuestions.batchId, batchId),
          isNull(oralQuestions.withdrawnAt),
        ),
      )
      .returning({ id: oralQuestions.id });
    if (changed.length === 0) throw new AccessError("not_found");
    await writeAudit(scope, {
      actorMembershipId: access.membershipId,
      action: "oral_question.withdrawn",
      resourceType: "oral_question",
      resourceId: id,
    });
  });
}

import { and, desc, eq, gte, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  growthStepChanges,
  memberships,
  practiceAttempts,
  quizAttempts,
} from "@/db/schema";
import { addDays, dayIn, momentAt, type Day } from "@/lib/dates";
import { getEnv } from "@/lib/env";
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
import { loadShared, type OwnFeedback } from "@/modules/evaluations/student";
import { loadPracticeAi, type PracticeAiFeedback } from "@/modules/practice-ai";
import { loadOwnPractice, type OwnTry } from "@/modules/practice/student";
import type { Tally } from "@/modules/quizzes/results";
import { loadClosedResults } from "@/modules/quizzes/student";
import {
  applyChanges,
  compareSimilar,
  STEP_DAYS,
  suggestSteps,
  type Comparison,
  type ShownStep,
} from "./rules";

export type { Comparison, ShownStep } from "./rules";

/** Each source stays what it is. Nothing here is added up or turned into something else. */
export type TimelineEntry = { day: Day; at: Date } & (
  | { source: "feedback"; feedback: OwnFeedback }
  | { source: "mark"; feedback: OwnFeedback }
  | { source: "quiz"; quizId: string; title: string; counts: Tally }
  | { source: "practice"; attempt: OwnTry }
  | { source: "ai"; attempt: OwnTry; feedback: PracticeAiFeedback }
);
export type Growth = {
  steps: ShownStep[];
  /** Only for teachers. */
  removed: ShownStep[];
  comparisons: Comparison[];
  timeline: TimelineEntry[];
};

async function loadGrowth(
  scope: TenantScope,
  studentId: string,
): Promise<Growth> {
  const { tenantId, tx } = scope;
  const zone = getEnv().TIME_ZONE;
  const shared = await loadShared(scope, studentId);
  const quizzes = (await loadClosedResults(scope, studentId)).map((one) => ({
    ...one,
    day: dayIn(zone, one.at),
  }));
  const practice = await loadOwnPractice(scope, { membershipId: studentId });
  const tries = practice.history;
  const ai = await loadPracticeAi(
    scope,
    tries.map((one) => one.id),
  );
  const changes = await tx
    .select({
      key: growthStepChanges.key,
      change: growthStepChanges.change,
      text: growthStepChanges.text,
      by: memberships.name,
    })
    .from(growthStepChanges)
    .innerJoin(
      memberships,
      and(
        eq(memberships.tenantId, growthStepChanges.tenantId),
        eq(memberships.id, growthStepChanges.changedByMembershipId),
      ),
    )
    .where(
      and(
        eq(growthStepChanges.tenantId, tenantId),
        eq(growthStepChanges.membershipId, studentId),
      ),
    )
    .orderBy(desc(growthStepChanges.createdAt));
  const evidence = {
    feedback: shared.map((one) => ({
      ...one,
      day: one.heldOn,
      at: one.sharedAt,
    })),
    quizzes,
    assigned: practice.assigned,
    choose: practice.choose,
    tries,
  };
  const { shown, removed } = applyChanges(
    suggestSteps(evidence, addDays(today(), -STEP_DAYS)),
    changes,
  );
  const timeline: TimelineEntry[] = [
    ...shared.flatMap((feedback): TimelineEntry[] => {
      const when = { day: feedback.heldOn, at: feedback.sharedAt, feedback };
      return [
        { ...when, source: "feedback" },
        ...(feedback.mark ? [{ ...when, source: "mark" as const }] : []),
      ];
    }),
    ...quizzes.map(({ day, at, quizId, title, counts }) => ({
      source: "quiz" as const,
      day,
      at,
      quizId,
      title,
      counts,
    })),
    ...tries.flatMap((attempt): TimelineEntry[] => {
      const feedback = ai.get(attempt.id);
      return [
        { source: "practice", day: attempt.day, at: attempt.at, attempt },
        ...(feedback
          ? [
              {
                source: "ai" as const,
                day: dayIn(zone, feedback.at),
                at: feedback.at,
                attempt,
                feedback,
              },
            ]
          : []),
      ];
    }),
  ];
  return {
    steps: shown,
    removed,
    comparisons: compareSimilar(evidence),
    timeline: timeline.sort(
      (a, b) => b.day.localeCompare(a.day) || b.at.getTime() - a.at.getTime(),
    ),
  };
}

export async function readOwnGrowth(
  access: Access,
): Promise<Omit<Growth, "removed">> {
  requirePermission(access, "growth.read_own");
  const { steps, comparisons, timeline } = await getDatabase().withTenant(
    access.tenantId,
    (scope) => loadGrowth(scope, access.membershipId),
  );
  return { steps, comparisons, timeline };
}

/** For a teacher of a batch the student is in today. Everyone else is told it does not exist. */
async function requireStudent(
  scope: TenantScope,
  access: Access,
  studentId: string,
): Promise<string> {
  if (
    !can(access, "growth.read_assigned") ||
    !z.uuid().safeParse(studentId).success
  )
    throw new AccessError("not_found");
  const taught = await taughtBatches(scope, access);
  const place = (
    await loadPlaces(scope, "student", (t) => eq(t.membershipId, studentId))
  ).find((one) => one.when === "now" && taught.has(one.batchId));
  if (!place) throw new AccessError("not_found");
  return place.personName;
}

export async function readStudentGrowth(
  access: Access,
  studentId: string,
): Promise<Growth & { name: string }> {
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const name = await requireStudent(scope, access, studentId);
    return { name, ...(await loadGrowth(scope, studentId)) };
  });
}

const changeSchema = z.discriminatedUnion("change", [
  z.object({
    change: z.literal("changed"),
    text: z
      .string()
      .trim()
      .min(1, "Write the next step.")
      .max(300, "Use at most 300 characters."),
  }),
  z.object({ change: z.literal("removed") }),
  z.object({ change: z.literal("restored") }),
]);
export type StepChangeInput = z.input<typeof changeSchema>;

export async function changeStep(
  access: Access,
  studentId: string,
  key: string,
  input: StepChangeInput,
) {
  requirePermission(access, "growth.read_assigned");
  const values = changeSchema.parse(input);
  await getDatabase().withTenant(access.tenantId, async (scope) => {
    await requireStudent(scope, access, studentId);
    const { steps, removed } = await loadGrowth(scope, studentId);
    if (![...steps, ...removed].some((step) => step.key === key))
      throw new InputError("form", "This step is not there any more.");
    if (key.startsWith("assigned:"))
      throw new InputError(
        "form",
        "A teacher gave this practice. Take it back on the practice page.",
      );
    await scope.tx.insert(growthStepChanges).values({
      tenantId: scope.tenantId,
      membershipId: studentId,
      key,
      change: values.change,
      text: values.change === "changed" ? values.text : null,
      changedByMembershipId: access.membershipId,
    });
    await writeAudit(scope, {
      actorMembershipId: access.membershipId,
      action: `growth_step.${values.change}`,
      resourceType: "membership",
      resourceId: studentId,
    });
  });
}

export const COUNT_DAYS = 30;
export type GrowthCounts = {
  quizStudents: number;
  practiceStudents: number;
  practices: number;
};

/** For the Director: how many, never who, and nothing of what was written or how well it went. */
export async function readGrowthCounts(access: Access): Promise<GrowthCounts> {
  requirePermission(access, "growth.counts");
  const zone = getEnv().TIME_ZONE;
  const from = momentAt(`${addDays(today(), 1 - COUNT_DAYS)}T00:00`, zone)!;
  return getDatabase().withTenant(access.tenantId, async ({ tenantId, tx }) => {
    const [quiz] = await tx
      .select({
        students: sql<number>`count(distinct ${quizAttempts.membershipId})::int`,
      })
      .from(quizAttempts)
      .where(
        and(
          eq(quizAttempts.tenantId, tenantId),
          isNotNull(quizAttempts.startedAt),
          gte(quizAttempts.startedAt, from),
        ),
      );
    const [practice] = await tx
      .select({
        students: sql<number>`count(distinct ${practiceAttempts.membershipId})::int`,
        practices: sql<number>`count(*)::int`,
      })
      .from(practiceAttempts)
      .where(
        and(
          eq(practiceAttempts.tenantId, tenantId),
          gte(practiceAttempts.createdAt, from),
        ),
      );
    return {
      quizStudents: quiz!.students,
      practiceStudents: practice!.students,
      practices: practice!.practices,
    };
  });
}

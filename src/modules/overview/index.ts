import { and, eq, gte, inArray, isNotNull, min } from "drizzle-orm";
import { getDatabase, type TenantScope } from "@/db";
import {
  evaluationNotes,
  evaluations,
  practiceAttempts,
  quizAttempts,
} from "@/db/schema";
import { addDays, momentAt, type Day } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import { today } from "@/lib/today";
import { requirePermission, type Access } from "@/modules/access";
import {
  loadActivities,
  loadGroups,
  loadParticipants,
  targetsOf,
} from "@/modules/activities/records";
import { loadBatches, loadPlaces } from "@/modules/batches";
import { loadStates } from "@/modules/evaluations/state";
import { loadPeople, type Person } from "@/modules/people/records";
import { loadAssignments, loadTasks } from "@/modules/practice/records";
import { loadQuizzes } from "@/modules/quizzes/records";

/** What is counted under "What is happening". */
export const OVERVIEW_DAYS = 30;
/** A note that waits longer than this is shown to the Director. */
export const LATE_DAYS = 3;

export type LateActivity = {
  id: string;
  title: string;
  batchName: string;
  teachers: string[];
  heldOn: Day;
  /** Notes that were saved more than three days ago and have no shared feedback. */
  notes: number;
};
export type BatchOverview = {
  id: string;
  name: string;
  courseName: string;
  teachers: string[];
  students: number;
  activities: {
    id: string;
    title: string;
    heldOn: Day;
    /** One is expected for each student, or for each group, who took part. */
    shared: number;
    expected: number;
  }[];
  quizzes: { id: string; title: string; opensAt: Date; doneBy: number }[];
  practice: {
    id: string;
    title: string;
    givenAt: Date;
    /** 1 when it was given to one student. */
    givenTo: number;
    doneBy: number;
  }[];
};
export type Overview = {
  withoutBatch: Person[];
  withoutTeacher: BatchOverview[];
  /** No working login: not invited, not accepted, or the invitation has ended. */
  withoutLogin: Person[];
  /** A birth date or a parent's consent is missing. */
  missingDetails: Person[];
  late: LateActivity[];
  /** Open batches. */
  batches: BatchOverview[];
};

/**
 * For the Director: how much, never what. Only titles, names of people and batches, and counts are read here. No note,
 * mark, feedback, answer or result is asked from the database.
 *
 * Every number on the overview is the length or the sum of one of these lists, and the page behind the number shows the
 * same list, so the two cannot differ.
 */
export async function readOverview(
  access: Access,
  now = new Date(),
): Promise<Overview> {
  for (const permission of [
    "people.read",
    "batches.read",
    "feedback.progress",
    "growth.counts",
  ] as const)
    requirePermission(access, permission);
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const people = (await loadPeople(scope)).filter(
      (person) => person.status !== "removed",
    );
    const present = async (kind: "teacher" | "student") =>
      (await loadPlaces(scope, kind)).filter(
        (place) =>
          place.when === "now" && !place.personRemoved && !place.batchArchived,
      );
    const teachers = await present("teacher");
    const students = await present("student");
    const open = (await loadBatches(scope)).filter((batch) => !batch.archived);
    const from = addDays(today(), 1 - OVERVIEW_DAYS);
    const since = momentAt(`${from}T00:00`, getEnv().TIME_ZONE)!;

    const { held, late } = await loadHeld(scope, from, now);
    const quizzes = await loadQuizCounts(
      scope,
      open.map((batch) => batch.id),
      since,
      now,
    );
    const practice = await loadPracticeCounts(
      scope,
      open.map((batch) => batch.id),
      students,
      since,
    );
    const teachersOf = (batchId: string) =>
      teachers
        .filter((place) => place.batchId === batchId)
        .map((place) => place.personName);
    const batches = open.map(({ id, name, courseName }): BatchOverview => ({
      id,
      name,
      courseName,
      teachers: teachersOf(id),
      students: students.filter((place) => place.batchId === id).length,
      activities: held.filter((one) => one.batchId === id),
      quizzes: quizzes.filter((one) => one.batchId === id),
      practice: practice.filter((one) => one.batchId === id),
    }));
    return {
      withoutBatch: people.filter(
        (person) =>
          person.roles.includes("student") &&
          !students.some((place) => place.personId === person.id),
      ),
      withoutTeacher: batches.filter((batch) => batch.teachers.length === 0),
      withoutLogin: people.filter((person) => person.status !== "active"),
      missingDetails: people.filter((person) => person.needs),
      late: late.map(({ batchId, ...one }) => ({
        ...one,
        teachers: teachersOf(batchId),
      })),
      batches,
    };
  });
}

/** Activities held in open batches: those of the last weeks, and those of any day where notes wait too long. */
async function loadHeld(scope: TenantScope, from: Day, now: Date) {
  const { tenantId, tx } = scope;
  const activities = (await loadActivities(scope, "open_batches")).filter(
    (one) =>
      !one.archived &&
      (one.status === "in_progress" || one.status === "completed"),
  );
  const ids = activities.map((activity) => activity.id);
  const people = await loadParticipants(scope, ids);
  const groups = await loadGroups(scope, ids);
  const states = await loadStates(scope, ids);
  const firstNotes =
    ids.length === 0
      ? []
      : await tx
          .select({
            id: evaluationNotes.evaluationId,
            at: min(evaluationNotes.createdAt),
          })
          .from(evaluationNotes)
          .innerJoin(
            evaluations,
            and(
              eq(evaluations.tenantId, evaluationNotes.tenantId),
              eq(evaluations.id, evaluationNotes.evaluationId),
            ),
          )
          .where(
            and(
              eq(evaluationNotes.tenantId, tenantId),
              inArray(evaluations.activityId, ids),
            ),
          )
          .groupBy(evaluationNotes.evaluationId);
  const firstNote = new Map(firstNotes.map(({ id, at }) => [id, at]));
  const tooLate = new Date(now.getTime() - LATE_DAYS * 86_400_000);
  const all = activities.map((activity) => {
    const here = (row: { activityId: string }) =>
      row.activityId === activity.id;
    // Feedback for one member of a group is welcome but not expected, so it is neither done nor missing.
    const expected = targetsOf({
      ...activity,
      groups: groups.filter(here),
      people: people.filter(here),
    })
      .filter((target) => target.expected)
      .map((target) =>
        states.find((one) => (one.participantId ?? one.groupId) === target.id),
      );
    const { id, batchId, batchName, title, heldOn } = activity;
    return {
      about: { id, batchId, title, heldOn },
      batchName,
      shared: expected.filter((state) => state?.shared).length,
      expected: expected.length,
      notes: expected.filter((state) => {
        const at = state && !state.shared && firstNote.get(state.id);
        return !!at && at < tooLate;
      }).length,
    };
  });
  return {
    held: all
      .filter(({ about }) => about.heldOn >= from)
      .map(({ about, shared, expected }) => ({ ...about, shared, expected })),
    late: all
      .filter(({ notes }) => notes > 0)
      .map(({ about, batchName, notes }) => ({ ...about, batchName, notes }))
      .reverse(),
  };
}

/** Quizzes that opened in these days, and how many students began each. */
async function loadQuizCounts(
  scope: TenantScope,
  batchIds: string[],
  since: Date,
  now: Date,
) {
  const { tenantId, tx } = scope;
  const quizzes = (await loadQuizzes(scope, { batchIds })).filter(
    (quiz) =>
      quiz.published &&
      !quiz.archived &&
      quiz.opensAt >= since &&
      quiz.opensAt <= now,
  );
  if (quizzes.length === 0) return [];
  const began = await tx
    .selectDistinct({
      quizId: quizAttempts.quizId,
      personId: quizAttempts.membershipId,
    })
    .from(quizAttempts)
    .where(
      and(
        eq(quizAttempts.tenantId, tenantId),
        isNotNull(quizAttempts.startedAt),
        inArray(
          quizAttempts.quizId,
          quizzes.map((quiz) => quiz.id),
        ),
      ),
    );
  return quizzes.map(({ id, batchId, title, opensAt }) => ({
    id,
    batchId,
    title,
    opensAt,
    doneBy: began.filter((one) => one.quizId === id).length,
  }));
}

/** Practice that was given in these days, and how many of those it was given to have handed it in since. */
async function loadPracticeCounts(
  scope: TenantScope,
  batchIds: string[],
  students: { batchId: string; personId: string }[],
  since: Date,
) {
  const { tenantId, tx } = scope;
  const given = (await loadAssignments(scope, batchIds)).filter(
    (one) => one.createdAt >= since,
  );
  const taskIds = [...new Set(given.map((one) => one.taskId))];
  if (taskIds.length === 0) return [];
  const tasks = await loadTasks(scope, { ids: taskIds });
  const attempts = await tx
    .select({
      taskId: practiceAttempts.taskId,
      personId: practiceAttempts.membershipId,
      at: practiceAttempts.createdAt,
    })
    .from(practiceAttempts)
    .where(
      and(
        eq(practiceAttempts.tenantId, tenantId),
        inArray(practiceAttempts.taskId, taskIds),
        gte(practiceAttempts.createdAt, since),
      ),
    );
  return given.map((one) => {
    const to = students
      .filter(
        (place) =>
          place.batchId === one.batchId &&
          (!one.studentId || one.studentId === place.personId),
      )
      .map((place) => place.personId);
    return {
      id: one.id,
      batchId: one.batchId,
      title: tasks.find((task) => task.id === one.taskId)!.title,
      givenAt: one.createdAt,
      givenTo: to.length,
      doneBy: to.filter((personId) =>
        attempts.some(
          (attempt) =>
            attempt.taskId === one.taskId &&
            attempt.personId === personId &&
            attempt.at >= one.createdAt,
        ),
      ).length,
    };
  });
}

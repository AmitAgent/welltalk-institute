import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { eq } from "drizzle-orm";
import { getDatabase } from "@/db";
import { createDatabase } from "@/db/database";
import {
  accessLinks,
  activities,
  activityGroups,
  activityParticipants,
  aiUsage,
  announcementOpenings,
  announcements,
  announcementVersions,
  auditLogs,
  batchEnrollments,
  batches,
  courses,
  evaluationNotes,
  evaluations,
  feedbackAiDetails,
  feedbackOpenings,
  feedbackShares,
  feedbackVersions,
  guardianConsents,
  learningResources,
  membershipRoles,
  memberships,
  growthStepChanges,
  oralQuestions,
  practiceAiFeedback,
  practiceAssignments,
  practiceAttempts,
  practiceTasks,
  questionKeys,
  questions,
  quizAnswers,
  quizAttempts,
  quizKeys,
  quizMarks,
  quizVariants,
  quizzes,
  resourcePublications,
  resourceSources,
  resourceVersions,
  studentProfiles,
  teacherAssignments,
  tenants,
  users,
  type Role,
} from "@/db/schema";
import { buildAccess, type Access } from "@/modules/access";
import { requireSetting } from "../../scripts/lib/env";

export const appUrl = () => requireSetting("TEST_DATABASE_URL");
export const ownerUrl = () => requireSetting("TEST_DATABASE_OWNER_URL");

/** A plain connection with no institute scope. */
export async function connect(url: string) {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

export type Institute = {
  tenantId: string;
  userId: string;
  membershipId: string;
  batchId: string;
  activityId: string;
  participantId: string;
  evaluationId: string;
  noteId: string;
  resourceId: string;
  versionId: string;
  courseId: string;
  questionId: string;
  quizId: string;
  variantId: string;
  attemptId: string;
  taskId: string;
  practiceAttemptId: string;
  usageId: string;
};

/** One institute with a row in every tenant table. */
export async function createInstitute(
  url = ownerUrl(),
  tenantId: string = randomUUID(),
): Promise<Institute> {
  const [userId, membershipId] = [randomUUID(), randomUUID()];
  let batchId = "";
  let activityId = "";
  let participantId = "";
  let evaluationId = "";
  let noteId = "";
  let resourceId = "";
  let versionId = "";
  let courseId = "";
  let questionId = "";
  let quizId = "";
  let variantId = "";
  let attemptId = "";
  let taskId = "";
  const practiceAttemptId = randomUUID();
  const usageId = randomUUID();
  const owner = createDatabase(url, 1);
  try {
    await owner.withTenant(tenantId, async ({ tx }) => {
      await tx
        .insert(tenants)
        .values({ id: tenantId, slug: tenantId, name: "Sample institute" });
      await tx.insert(users).values({
        id: userId,
        name: "Sample Person",
        email: `${userId}@example.com`,
      });
      await tx
        .insert(memberships)
        .values({ id: membershipId, tenantId, userId, name: "Sample Person" });
      await tx
        .insert(membershipRoles)
        .values({ tenantId, membershipId, role: "teacher" });
      await tx.insert(accessLinks).values({
        tenantId,
        membershipId,
        purpose: "invitation",
        tokenHash: randomUUID(),
        expiresAt: new Date(),
        usedAt: new Date(),
      });
      const [course] = await tx
        .insert(courses)
        .values({ tenantId, name: "Sample course" })
        .returning();
      courseId = course!.id;
      const [batch] = await tx
        .insert(batches)
        .values({ tenantId, courseId: course!.id, name: "Sample batch" })
        .returning();
      batchId = batch!.id;
      const place = { tenantId, batchId, membershipId, startsOn: "2026-01-01" };
      await tx.insert(teacherAssignments).values(place);
      await tx.insert(batchEnrollments).values(place);
      await tx
        .insert(studentProfiles)
        .values({ tenantId, membershipId, phone: "0000000000" });
      await tx.insert(guardianConsents).values({
        tenantId,
        membershipId,
        sequence: 1,
        event: "given",
        guardianName: "Sample Parent",
        relationship: "mother",
        method: "in_person",
        happenedOn: "2026-01-01",
        wordingVersion: "placeholder-1",
        recordedByMembershipId: membershipId,
      });
      const [activity] = await tx
        .insert(activities)
        .values({
          tenantId,
          batchId,
          createdByMembershipId: membershipId,
          title: "Sample activity",
          type: "Debate",
          heldOn: "2026-01-01",
          mode: "group",
        })
        .returning();
      activityId = activity!.id;
      const [group] = await tx
        .insert(activityGroups)
        .values({ tenantId, activityId, name: "Group A", position: 0 })
        .returning();
      const [participant] = await tx
        .insert(activityParticipants)
        .values({ tenantId, activityId, membershipId, groupId: group!.id })
        .returning();
      participantId = participant!.id;
      const [evaluation] = await tx
        .insert(evaluations)
        .values({ tenantId, activityId, participantId })
        .returning();
      evaluationId = evaluation!.id;
      const [note] = await tx
        .insert(evaluationNotes)
        .values({
          tenantId,
          evaluationId,
          version: 1,
          note: "Sample note",
          writtenByMembershipId: membershipId,
        })
        .returning();
      noteId = note!.id;
      const [version] = await tx
        .insert(feedbackVersions)
        .values({
          tenantId,
          evaluationId,
          noteId,
          version: 1,
          source: "teacher",
          didWell: "Sample",
          workOn: "",
          nextStep: "",
          status: "approved",
          writtenByMembershipId: membershipId,
          decidedByMembershipId: membershipId,
          decidedAt: new Date(),
        })
        .returning();
      const [usage] = await tx
        .insert(aiUsage)
        .values({
          tenantId,
          evaluationId,
          requestedByMembershipId: membershipId,
          model: "sample",
          promptVersion: "sample",
          reservedCost: 0,
        })
        .returning();
      await tx.insert(feedbackAiDetails).values({
        tenantId,
        feedbackVersionId: version!.id,
        usageId: usage!.id,
        model: "sample",
        promptVersion: "sample",
        points: [],
        removed: [],
      });
      const [share] = await tx
        .insert(feedbackShares)
        .values({
          tenantId,
          evaluationId,
          feedbackVersionId: version!.id,
          sharedByMembershipId: membershipId,
        })
        .returning();
      await tx
        .insert(feedbackOpenings)
        .values({ tenantId, shareId: share!.id, membershipId });
      const [resource] = await tx
        .insert(learningResources)
        .values({
          tenantId,
          batchId,
          title: "Sample material",
          createdByMembershipId: membershipId,
        })
        .returning();
      resourceId = resource!.id;
      await tx.insert(resourceSources).values({
        tenantId,
        resourceId,
        kind: "description",
        pages: ["Sample lesson"],
        addedByMembershipId: membershipId,
      });
      const [material] = await tx
        .insert(resourceVersions)
        .values({
          tenantId,
          resourceId,
          version: 1,
          status: "approved",
          sections: [],
          writtenByMembershipId: membershipId,
          decidedByMembershipId: membershipId,
          decidedAt: new Date(),
        })
        .returning();
      versionId = material!.id;
      await tx.insert(resourcePublications).values({
        tenantId,
        resourceId,
        versionId,
        publishedByMembershipId: membershipId,
      });
      const key = { correct: null, example: "", explanation: "" };
      const [question] = await tx
        .insert(questions)
        .values({
          tenantId,
          courseId,
          kind: "short_answer",
          topic: "Sample",
          difficulty: "easy",
          prompt: "Sample question",
          createdByMembershipId: membershipId,
        })
        .returning();
      questionId = question!.id;
      await tx.insert(questionKeys).values({ tenantId, questionId, key });
      const [quiz] = await tx
        .insert(quizzes)
        .values({
          tenantId,
          batchId,
          title: "Sample quiz",
          minutes: 5,
          opensAt: new Date("2026-01-01T10:00Z"),
          closesAt: new Date("2026-01-01T11:00Z"),
          parts: [],
          createdByMembershipId: membershipId,
        })
        .returning();
      quizId = quiz!.id;
      const [variant] = await tx
        .insert(quizVariants)
        .values({ tenantId, quizId, label: "A", questions: [] })
        .returning();
      variantId = variant!.id;
      await tx.insert(quizKeys).values({ tenantId, variantId, keys: {} });
      const [attempt] = await tx
        .insert(quizAttempts)
        .values({ tenantId, quizId, variantId, membershipId, number: 1 })
        .returning();
      attemptId = attempt!.id;
      const answer = { tenantId, attemptId, questionId };
      await tx.insert(quizAnswers).values({ ...answer, text: "Sample" });
      await tx.insert(quizMarks).values({
        ...answer,
        version: 1,
        result: "right",
        markedByMembershipId: membershipId,
      });
      await tx.insert(oralQuestions).values({
        tenantId,
        batchId,
        membershipId,
        askedOn: "2026-01-01",
        topic: "Sample",
        result: "right",
        askedByMembershipId: membershipId,
      });
      await tx.insert(growthStepChanges).values({
        tenantId,
        membershipId,
        key: "sample",
        change: "removed",
        changedByMembershipId: membershipId,
      });
      const [task] = await tx
        .insert(practiceTasks)
        .values({
          tenantId,
          courseId,
          kind: "speaking",
          title: "Sample practice",
          topic: "Sample",
          seconds: 60,
          items: [],
          createdByMembershipId: membershipId,
        })
        .returning();
      taskId = task!.id;
      await tx.insert(practiceAssignments).values({
        tenantId,
        taskId,
        batchId,
        assignedByMembershipId: membershipId,
      });
      await tx.insert(practiceAttempts).values({
        id: practiceAttemptId,
        tenantId,
        taskId,
        membershipId,
        items: [],
        answers: {},
      });
      await tx.insert(aiUsage).values({
        id: usageId,
        tenantId,
        practiceAttemptId,
        requestedByMembershipId: membershipId,
        model: "sample",
        promptVersion: "sample",
        reservedCost: 0,
      });
      await tx.insert(practiceAiFeedback).values({
        tenantId,
        attemptId: practiceAttemptId,
        usageId,
        model: "sample",
        promptVersion: "sample",
        points: [],
        tryNext: "",
      });
      const [announcement] = await tx
        .insert(announcements)
        .values({
          id: randomUUID(),
          tenantId,
          batchId,
          writtenByMembershipId: membershipId,
        })
        .returning();
      const [words] = await tx
        .insert(announcementVersions)
        .values({
          tenantId,
          announcementId: announcement!.id,
          version: 1,
          title: "Sample announcement",
          text: "Sample text",
          writtenByMembershipId: membershipId,
        })
        .returning();
      await tx
        .insert(announcementOpenings)
        .values({ tenantId, versionId: words!.id, membershipId });
      await tx.insert(auditLogs).values({
        tenantId,
        action: "institute.created",
        resourceType: "institute",
        resourceId: tenantId,
      });
    });
  } finally {
    await owner.close();
  }
  return {
    tenantId,
    userId,
    membershipId,
    batchId,
    activityId,
    participantId,
    evaluationId,
    noteId,
    resourceId,
    versionId,
    courseId,
    questionId,
    quizId,
    variantId,
    attemptId,
    taskId,
    practiceAttemptId,
    usageId,
  };
}

/** Someone with a record in an institute that exists, and the access they would have when signed in. */
export async function addMember(
  tenantId: string,
  roles: Role[],
  name = "Sample Person",
): Promise<Access> {
  const membershipId = await getDatabase().withTenant(
    tenantId,
    async ({ tx }) => {
      const [person] = await tx
        .insert(memberships)
        .values({ tenantId, name })
        .returning();
      await tx
        .insert(membershipRoles)
        .values(
          roles.map((role) => ({ tenantId, membershipId: person!.id, role })),
        );
      return person!.id;
    },
  );
  return buildAccess({
    tenantId,
    membershipId,
    userId: randomUUID(),
    name,
    email: "sample@example.com",
    roles,
    twoFactorEnabled: true,
  });
}

/** What the audit log says about one record, oldest first. */
export const auditedActions = (tenantId: string, id: string) =>
  getDatabase().withTenant(tenantId, async ({ tx }) => {
    const rows = await tx
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.resourceId, id))
      .orderBy(auditLogs.createdAt);
    return rows.map((row) => row.action);
  });

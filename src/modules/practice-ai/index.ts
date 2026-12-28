import { and, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  aiUsage,
  batches,
  courses,
  practiceAiFeedback,
  type PracticeAiPoint,
} from "@/db/schema";
import { dayIn, momentAt } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import { AccessError, requirePermission, type Access } from "@/modules/access";
import { allAdults } from "@/modules/access/readiness";
import { ask, hasBudget, refuse, reserve } from "@/modules/ai/budget";
import { namesOfEveryone } from "@/modules/ai/everyone";
import {
  PRACTICE_PROMPT,
  practiceRequest,
  readPracticeAnswer,
  type SentAnswer,
} from "@/modules/ai/practice";
import { redact } from "@/modules/ai/redact";
import { aiSettings, type AiSettings } from "@/modules/ai/settings";
import {
  loadPractised,
  type PracticeAttempt,
} from "@/modules/practice/records";

/**
 * Feedback by AI on one written answer to a speaking prompt. It has its own table and is never a teacher's feedback, a
 * mark or a result. Nothing here reads or writes the teacher's evaluations.
 */

/** So that one person cannot use up the budget of everyone. */
export const PER_DAY = 5;
const MIN_WORDS = 5;

const COMPARE = "Compare your answer with the example.";
const SAY = {
  off: `AI is switched off. ${COMPARE}`,
  not_available: `AI feedback is not available. ${COMPARE}`,
  over_budget: `This month's AI budget is used up. ${COMPARE}`,
  day_used: `You can ask ${PER_DAY} times a day. Ask again tomorrow. ${COMPARE}`,
  too_short: `Your answer is too short for AI feedback. Try again with a few more sentences.`,
};
export type PracticeAiState = "ready" | keyof typeof SAY;
export const practiceAiText = (state: PracticeAiState) =>
  state === "ready" ? null : SAY[state];

export type PracticeAiFeedback = {
  points: PracticeAiPoint[];
  tryNext: string;
  at: Date;
};

async function requireOwnSpeaking(
  scope: TenantScope,
  access: Access,
  attemptId: string,
): Promise<PracticeAttempt> {
  if (!z.uuid().safeParse(attemptId).success)
    throw new AccessError("not_found");
  const [attempt] = await loadPractised(scope, { id: attemptId });
  if (attempt?.studentId !== access.membershipId || attempt.kind !== "speaking")
    throw new AccessError("not_found");
  return attempt;
}

/** The one place that decides it. */
async function stateOf(
  scope: TenantScope,
  access: Access,
  attempt: PracticeAttempt,
  settings: AiSettings | null,
): Promise<PracticeAiState> {
  if (!settings) return "off";
  // Under 18, or of unknown age: the same rule as for a teacher's note.
  if (!settings.under18 && !(await allAdults(scope, [access.membershipId])))
    return "not_available";
  const words = attempt.answers
    .map((one) => one.answer.match(/[\p{L}\p{M}\p{N}']+/gu)?.length ?? 0)
    .reduce((sum, n) => sum + n, 0);
  if (words < MIN_WORDS) return "too_short";
  const zone = getEnv().TIME_ZONE;
  const asked = await scope.tx.$count(
    aiUsage,
    and(
      eq(aiUsage.tenantId, scope.tenantId),
      eq(aiUsage.requestedByMembershipId, access.membershipId),
      isNotNull(aiUsage.practiceAttemptId),
      gte(aiUsage.createdAt, momentAt(`${dayIn(zone)}T00:00`, zone)!),
    ),
  );
  if (asked >= PER_DAY) return "day_used";
  return (await hasBudget(scope, settings)) ? "ready" : "over_budget";
}

export async function loadPracticeAi(
  { tenantId, tx }: TenantScope,
  attemptIds: string[],
): Promise<Map<string, PracticeAiFeedback>> {
  if (attemptIds.length === 0) return new Map();
  const rows = await tx
    .select()
    .from(practiceAiFeedback)
    .where(
      and(
        eq(practiceAiFeedback.tenantId, tenantId),
        inArray(practiceAiFeedback.attemptId, attemptIds),
      ),
    );
  return new Map(
    rows.map((row) => [
      row.attemptId,
      { points: row.points, tryNext: row.tryNext, at: row.createdAt },
    ]),
  );
}

/** For a page of an attempt that the caller may see: the student's own, or that of a student in the teacher's batch. */
export async function readPracticeAi(
  access: Access,
  attempt: PracticeAttempt,
  settings: AiSettings | null = aiSettings(),
): Promise<{ feedback: PracticeAiFeedback | null; state: PracticeAiState }> {
  return getDatabase().withTenant(access.tenantId, async (scope) => ({
    feedback:
      (await loadPracticeAi(scope, [attempt.id])).get(attempt.id) ?? null,
    state:
      attempt.studentId === access.membershipId && attempt.kind === "speaking"
        ? await stateOf(scope, access, attempt, settings)
        : "off",
  }));
}

const PART = /^=== (?:Prompt|Your answer) \d+ ===$/m;

/** The prompts and answers as one text, with private words taken out. */
async function prepare(scope: TenantScope, attempt: PracticeAttempt) {
  const places = await scope.tx
    .select({ batch: batches.name, course: courses.name })
    .from(batches)
    .innerJoin(
      courses,
      and(
        eq(courses.tenantId, batches.tenantId),
        eq(courses.id, batches.courseId),
      ),
    )
    .where(eq(batches.tenantId, scope.tenantId));
  const own = (text: string) => text.replace(/^===/gm, "= =");
  const written = attempt.answers.filter((one) => one.answer.trim());
  const safe = redact(
    written
      .map(
        (one, i) =>
          `=== Prompt ${i + 1} ===\n${own(one.prompt)}\n=== Your answer ${i + 1} ===\n${own(one.answer)}`,
      )
      .join("\n"),
    {
      ...(await namesOfEveryone(scope)),
      places: places.flatMap((place) => [place.batch, place.course]),
    },
  );
  const parts = safe.text.split(PART).slice(1);
  const sent: SentAnswer[] = [];
  for (let i = 0; i < parts.length; i += 2)
    sent.push({ prompt: parts[i]!.trim(), answer: parts[i + 1]!.trim() });
  return { safe, sent };
}

/** Only shown to the student. Nothing is sent. */
export async function previewPracticeForAi(
  access: Access,
  attemptId: string,
  settings: AiSettings | null = aiSettings(),
): Promise<{ text: string }> {
  requirePermission(access, "practice.do");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const attempt = await requireOwnSpeaking(scope, access, attemptId);
    const state = await stateOf(scope, access, attempt, settings);
    if (state !== "ready") return refuse(SAY[state]);
    return { text: (await prepare(scope, attempt)).safe.text };
  });
}

/** `text` is what the student saw and agreed to send. */
export async function askPracticeFeedback(
  access: Access,
  attemptId: string,
  text: string,
  settings: AiSettings | null = aiSettings(),
): Promise<void> {
  requirePermission(access, "practice.do");
  const ready = await getDatabase().withTenant(
    access.tenantId,
    async (scope) => {
      // One question of a person at a time, or several at once would all be counted as the first.
      await scope.tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${`practice-ai:${access.membershipId}`}, 0))`,
      );
      const attempt = await requireOwnSpeaking(scope, access, attemptId);
      if ((await loadPracticeAi(scope, [attemptId])).size > 0) return null;
      const state = await stateOf(scope, access, attempt, settings);
      if (state !== "ready") return refuse(SAY[state]);
      const { safe, sent } = await prepare(scope, attempt);
      if (safe.text !== text)
        refuse("The text has changed. Look at it again before you send it.");
      const request = practiceRequest(sent);
      const usageId = await reserve(
        scope,
        access,
        settings!,
        request,
        { practiceAttemptId: attemptId },
        PRACTICE_PROMPT,
        SAY.over_budget,
      );
      return { usageId, request, safe, sent };
    },
  );
  if (!ready) return;
  const { usageId, request, safe, sent } = ready;
  const { points, tryNext } = await ask(
    access,
    settings!,
    usageId,
    request,
    (answer) => readPracticeAnswer(answer, sent, safe),
    `Your answer is saved. ${COMPARE}`,
  );
  await getDatabase().withTenant(access.tenantId, ({ tenantId, tx }) =>
    tx
      .insert(practiceAiFeedback)
      .values({
        tenantId,
        attemptId,
        usageId,
        model: settings!.provider.model,
        promptVersion: PRACTICE_PROMPT,
        points,
        tryNext,
      })
      .onConflictDoNothing(),
  );
}

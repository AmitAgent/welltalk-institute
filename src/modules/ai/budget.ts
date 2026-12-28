import { and, eq, gte, sql, type SQL } from "drizzle-orm";
import { getDatabase, type TenantScope } from "@/db";
import { aiUsage } from "@/db/schema";
import { dayIn } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import { InputError } from "@/lib/input-error";
import { logError } from "@/lib/log";
import type { Access } from "@/modules/access";
import { ProviderError, type TextAnswer, type TextRequest } from "./provider";
import { costOf, worstCost, type AiSettings } from "./settings";

/** Every request to a model goes through here, whatever it is for, so all of them share one monthly budget. */

/** Turns a refusal into what the person reads. */
export const refuse = (message: string): never => {
  throw new InputError("ai", message);
};

const PROBLEMS = {
  timeout: (safe: string) => `The AI took too long. ${safe}`,
  unavailable: (safe: string) => `The AI cannot be reached right now. ${safe}`,
  refused: (safe: string) =>
    `The AI service refused the request. ${safe} If it happens again, tell the person who looks after WellTalk.`,
  cut_off: (safe: string) => `The AI's answer was cut off. ${safe}`,
  unreadable: (safe: string) => `The AI's answer could not be used. ${safe}`,
};

/** Starts on the first of the month at the institute. */
const monthStart = () => {
  const { TIME_ZONE: zone } = getEnv();
  return sql`(${`${dayIn(zone).slice(0, 7)}-01`}::timestamp at time zone ${zone})`;
};

async function spentThisMonth({ tenantId, tx }: TenantScope) {
  const [row] = await tx
    .select({
      total: sql<string>`coalesce(sum(coalesce(${aiUsage.cost}, ${aiUsage.reservedCost})), 0)`,
    })
    .from(aiUsage)
    .where(
      and(eq(aiUsage.tenantId, tenantId), gte(aiUsage.createdAt, monthStart())),
    );
  return Number(row!.total);
}

/** For a page. The budget is checked again, exactly, when something is asked for. */
export const hasBudget = async (scope: TenantScope, settings: AiSettings) =>
  (await spentThisMonth(scope)) < settings.monthlyBudget;

/** What a request is for. Exactly one is set. */
type Purpose = Partial<
  Pick<
    typeof aiUsage.$inferInsert,
    "evaluationId" | "resourceId" | "practiceAttemptId"
  >
>;

/** Someone pressed twice. After this long the first request has certainly ended. */
const RUNNING_MS = 60_000;

/** Takes the worst-case cost from the month's budget. Returns the id to settle afterwards. */
export async function reserve(
  { tenantId, tx }: TenantScope,
  access: Access,
  settings: AiSettings,
  request: TextRequest,
  purpose: Purpose,
  promptVersion: string,
  overBudget: string,
): Promise<string> {
  const reservedCost = worstCost(settings, request);
  // One at a time for the institute, so two requests cannot both take the last of the budget.
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`ai-budget:${tenantId}`}, 0))`,
  );
  const same = (Object.keys(purpose) as (keyof Purpose)[]).map((key): SQL =>
    eq(aiUsage[key], purpose[key]!),
  );
  const running = await tx.$count(
    aiUsage,
    and(
      eq(aiUsage.tenantId, tenantId),
      ...same,
      eq(aiUsage.status, "reserved"),
      gte(aiUsage.createdAt, new Date(Date.now() - RUNNING_MS)),
    ),
  );
  if (running > 0) refuse("A text is already being written. Wait a moment.");
  if (
    (await spentThisMonth({ tenantId, tx })) + reservedCost >
    settings.monthlyBudget
  )
    refuse(overBudget);
  const [usage] = await tx
    .insert(aiUsage)
    .values({
      tenantId,
      ...purpose,
      requestedByMembershipId: access.membershipId,
      model: settings.provider.model,
      promptVersion,
      reservedCost,
    })
    .returning({ id: aiUsage.id });
  return usage!.id;
}

/** The real cost. Without the provider's own numbers the reserved cost stays. */
async function settle(
  { tenantId, tx }: TenantScope,
  settings: AiSettings,
  usageId: string,
  status: "done" | "failed",
  usage: TextAnswer["usage"],
  free = false,
) {
  await tx
    .update(aiUsage)
    .set({
      status,
      cost: free ? 0 : usage ? costOf(settings, usage) : null,
      inputTokens: usage?.inputTokens ?? null,
      outputTokens: usage?.outputTokens ?? null,
      finishedAt: new Date(),
    })
    .where(and(eq(aiUsage.tenantId, tenantId), eq(aiUsage.id, usageId)));
}

/**
 * Asks, reads the answer with `read`, and writes the cost down by itself, so it is known even when the result cannot be
 * saved. Call it outside a transaction: nothing may be locked while waiting. `safe` tells the person how to go on.
 */
export async function ask<T>(
  access: Access,
  settings: AiSettings,
  usageId: string,
  request: TextRequest,
  read: (answer: string) => T | null,
  safe: string,
): Promise<T> {
  const settled = (
    ...rest: ["done" | "failed", TextAnswer["usage"], boolean?]
  ) =>
    getDatabase().withTenant(access.tenantId, (scope) =>
      settle(scope, settings, usageId, ...rest),
    );
  let answer: TextAnswer;
  let result: T | null;
  try {
    answer = await settings.provider.complete(request);
    result = read(answer.text);
  } catch (error) {
    const known = error instanceof ProviderError ? error : null;
    await settled("failed", known?.usage ?? null, known?.free);
    if (!known) throw error;
    logError("ai.failed", known, { tenantId: access.tenantId });
    return refuse(PROBLEMS[known.kind](safe));
  }
  await settled(result ? "done" : "failed", answer.usage);
  return result ?? refuse(PROBLEMS.unreadable(safe));
}

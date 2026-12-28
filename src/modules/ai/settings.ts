import { getEnv, type Env } from "@/lib/env";
import { mockProvider } from "./mock";
import {
  openAiCompatible,
  type TextProvider,
  type TextRequest,
} from "./provider";

/** Money is in millionths of the budget's currency; prices are for a million tokens. */
export type AiSettings = {
  provider: TextProvider;
  inputPrice: number;
  outputPrice: number;
  monthlyBudget: number;
  /** False: nothing about a student under 18, or of unknown age, goes to the AI. */
  under18: boolean;
};

/** Null when AI is off. Everything must still work then. */
export function aiSettings(env: Env = getEnv()): AiSettings | null {
  if (env.AI_TEXT_PROVIDER === "off") return null;
  const under18 = env.AI_UNDER_18 === "allowed";
  if (env.AI_TEXT_PROVIDER === "mock")
    return {
      provider: mockProvider,
      inputPrice: env.AI_TEXT_INPUT_PRICE ?? 1_000_000,
      outputPrice: env.AI_TEXT_OUTPUT_PRICE ?? 1_000_000,
      monthlyBudget: env.AI_MONTHLY_BUDGET ?? 1_000_000_000,
      under18,
    };
  // parseEnv has checked that these are set.
  return {
    provider: openAiCompatible({
      baseUrl: env.AI_TEXT_BASE_URL!,
      model: env.AI_TEXT_MODEL!,
      apiKey: env.AI_TEXT_API_KEY!,
    }),
    inputPrice: env.AI_TEXT_INPUT_PRICE!,
    outputPrice: env.AI_TEXT_OUTPUT_PRICE!,
    monthlyBudget: env.AI_MONTHLY_BUDGET!,
    under18,
  };
}

/** Always rounded up, so the budget is never passed by a fraction. */
export const costOf = (
  { inputPrice, outputPrice }: Pick<AiSettings, "inputPrice" | "outputPrice">,
  { inputTokens, outputTokens }: { inputTokens: number; outputTokens: number },
) =>
  Math.ceil(
    (inputTokens * inputPrice + outputTokens * outputPrice) / 1_000_000,
  );

/** A token is never shorter than one byte, and the message format adds a few of its own. */
const FORMAT_TOKENS = 200;
export const worstCost = (
  prices: Pick<AiSettings, "inputPrice" | "outputPrice">,
  request: TextRequest,
) =>
  costOf(prices, {
    inputTokens:
      Buffer.byteLength(request.system + request.user) + FORMAT_TOKENS,
    outputTokens: request.maxOutputTokens,
  });

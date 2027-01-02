import { z } from "zod";

export type TextRequest = {
  system: string;
  user: string;
  maxOutputTokens: number;
};
export type TextAnswer = {
  text: string;
  /** Null when the provider does not say. The reserved cost is kept then. */
  usage: { inputTokens: number; outputTokens: number } | null;
};
/** The only thing the rest of the app knows about a text model. */
export interface TextProvider {
  model: string;
  complete(request: TextRequest): Promise<TextAnswer>;
}

/** `free` is true only when the provider certainly did no work. Otherwise the reserved cost is kept. */
export class ProviderError extends Error {
  /** The log keeps codes and leaves messages out. */
  readonly code: string;
  constructor(
    readonly kind: "timeout" | "unavailable" | "refused" | "cut_off",
    readonly free: boolean,
    readonly usage: TextAnswer["usage"] = null,
  ) {
    super(kind);
    this.name = "ProviderError";
    this.code = kind;
  }
}

export const TIMEOUT_MS = 30_000;

const answerSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({ content: z.string().nullable() }),
        finish_reason: z.string().nullish(),
      }),
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number().int().min(0),
      completion_tokens: z.number().int().min(0),
    })
    .nullish(),
});

/** Any service that speaks the "chat completions" format over HTTP. */
export function openAiCompatible({
  baseUrl,
  model,
  apiKey,
  timeoutMs = TIMEOUT_MS,
}: {
  baseUrl: string;
  model: string;
  apiKey: string;
  timeoutMs?: number;
}): TextProvider {
  return {
    model,
    async complete({ system, user, maxOutputTokens }) {
      let response: Response;
      let body: unknown;
      try {
        response = await fetch(
          `${baseUrl.replace(/\/+$/, "")}/chat/completions`,
          {
            method: "POST",
            headers: {
              authorization: `Bearer ${apiKey}`,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              model,
              messages: [
                { role: "system", content: system },
                { role: "user", content: user },
              ],
              max_tokens: maxOutputTokens,
              temperature: 0.2,
              response_format: { type: "json_object" },
            }),
            // A redirect could carry the key and the note somewhere else.
            redirect: "error",
            signal: AbortSignal.timeout(timeoutMs),
          },
        );
        // The provider's own error text can repeat the note, so it is never read or logged.
        if (response.ok) body = await response.json();
        else await response.body?.cancel();
      } catch (error) {
        const timedOut = (error as Error).name === "TimeoutError";
        throw new ProviderError(timedOut ? "timeout" : "unavailable", false);
      }
      if (!response.ok) {
        const refused = response.status >= 400 && response.status < 500;
        throw new ProviderError(refused ? "refused" : "unavailable", refused);
      }
      const answer = answerSchema.safeParse(body);
      if (!answer.success) throw new ProviderError("unavailable", false);
      const { choices, usage } = answer.data;
      const used = usage
        ? {
            inputTokens: usage.prompt_tokens,
            outputTokens: usage.completion_tokens,
          }
        : null;
      if (choices[0]!.finish_reason === "length")
        throw new ProviderError("cut_off", false, used);
      return { text: choices[0]!.message.content ?? "", usage: used };
    },
  };
}

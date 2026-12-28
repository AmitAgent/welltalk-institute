import { z } from "zod";

const isLocal = (url: string) =>
  ["localhost", "127.0.0.1"].includes(new URL(url).hostname);

/** "0.15" as millionths of the budget's currency. Whole numbers, so adding up a month loses nothing. */
const money = z
  .string()
  .regex(/^\d{1,7}(\.\d{1,6})?$/)
  .transform((text) => Math.round(Number(text) * 1_000_000));

const settings = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  /** Signs cookies and encrypts two-factor secrets. Changing it signs everyone out and breaks two-factor. */
  AUTH_SECRET: z.string().min(32),
  /** The address people open. Links are built from it, never from the request. */
  APP_URL: z
    .url({ protocol: /^https?$/ })
    .refine((url) => url.startsWith("https:") || isLocal(url)),
  /** The institute this server is for. It is never taken from anything the browser sends. */
  INSTITUTE_ID: z.uuid(),
  /** The header in which our own proxy writes the visitor's address. Leave it out when there is no such proxy. */
  CLIENT_IP_HEADER: z
    .string()
    .regex(/^[a-z0-9-]+$/i)
    .optional(),
  /** Decides which day it is, for ages and for first and last days in a batch. */
  TIME_ZONE: z
    .string()
    .refine((zone) => {
      try {
        return !!new Intl.DateTimeFormat("en", { timeZone: zone });
      } catch {
        return false;
      }
    })
    .default("Asia/Kolkata"),
  /** "yes" writes "Sample data" on every page. Only the demo sets it. */
  SAMPLE_DATA: z.enum(["yes", "no"]).default("no"),
  /** Uploaded files are kept in this folder, outside anything the web server shows. */
  FILES_FOLDER: z.string().min(1).default(".files"),
  /** Who writes the feedback drafts. "mock" is for tests and trying things out on this machine only. */
  AI_TEXT_PROVIDER: z.enum(["off", "openai_compatible", "mock"]).default("off"),
  /** For example https://provider.example/v1. "/chat/completions" is added. */
  AI_TEXT_BASE_URL: z
    .url({ protocol: /^https?$/ })
    .refine((url) => url.startsWith("https:") || isLocal(url))
    .optional(),
  AI_TEXT_MODEL: z.string().min(1).optional(),
  AI_TEXT_API_KEY: z.string().min(1).optional(),
  /** Per million tokens, in the same currency as the budget. */
  AI_TEXT_INPUT_PRICE: money.optional(),
  AI_TEXT_OUTPUT_PRICE: money.optional(),
  /** For one institute and one calendar month. */
  AI_MONTHLY_BUDGET: money.optional(),
  /**
   * May a note about a student under 18, or AI practice of theirs, go to the AI? "blocked" until the institute has
   * answered decision D3 in docs/DECISIONS.md.
   */
  AI_UNDER_18: z.enum(["blocked", "allowed"]).default("blocked"),
});

const AI_NEEDS = [
  "AI_TEXT_BASE_URL",
  "AI_TEXT_MODEL",
  "AI_TEXT_API_KEY",
  "AI_TEXT_INPUT_PRICE",
  "AI_TEXT_OUTPUT_PRICE",
  "AI_MONTHLY_BUDGET",
] as const;

const schema = settings.superRefine((env, context) => {
  const wrong = (name: string) =>
    context.addIssue({ code: "custom", path: [name], message: "needed" });
  if (env.AI_TEXT_PROVIDER === "openai_compatible")
    for (const name of AI_NEEDS) if (env[name] === undefined) wrong(name);
  if (env.AI_TEXT_PROVIDER === "mock" && !isLocal(env.APP_URL))
    wrong("AI_TEXT_PROVIDER");
});

export type Env = z.infer<typeof schema>;

/** The message names the settings, never their values: a value can hold a password. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  // An empty line in .env means "not set" for the optional AI settings.
  const result = schema.safeParse(
    Object.fromEntries(
      Object.entries(source).filter(
        ([name, value]) => !(name.startsWith("AI_") && value === ""),
      ),
    ),
  );
  if (result.success) return result.data;
  const names = [...new Set(result.error.issues.map((i) => i.path.join(".")))];
  throw new Error(
    `Missing or invalid environment settings: ${names.join(", ")}. See docs/SETUP.md.`,
  );
}

let env: Env | undefined;
export const getEnv = () => (env ??= parseEnv(process.env));

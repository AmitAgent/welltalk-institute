import { z } from "zod";

const isLocal = (url: string) =>
  ["localhost", "127.0.0.1"].includes(new URL(url).hostname);

const schema = z.object({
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
});

export type Env = z.infer<typeof schema>;

/** The message names the settings, never their values: a value can hold a password. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = schema.safeParse(source);
  if (result.success) return result.data;
  const names = [...new Set(result.error.issues.map((i) => i.path.join(".")))];
  throw new Error(
    `Missing or invalid environment settings: ${names.join(", ")}. See docs/SETUP.md.`,
  );
}

let env: Env | undefined;
export const getEnv = () => (env ??= parseEnv(process.env));

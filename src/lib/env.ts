import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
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

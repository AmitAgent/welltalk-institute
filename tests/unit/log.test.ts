import { inspect } from "node:util";
import { afterEach, expect, it, vi } from "vitest";
import { withoutValues } from "@/db/database";
import { logError } from "@/lib/log";

afterEach(() => vi.restoreAllMocks());

it("keeps the code and drops the message, detail and unknown fields", () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  const driver = Object.assign(
    new Error('Key (email)=("asha@example.com") exists'),
    { code: "23505", constraint: "users_email_unique", detail: "asha" },
  );
  const error = new Error(
    "Failed query: insert asha@example.com\nparams: asha",
    {
      cause: driver,
    },
  );
  logError("save_failed", error, {
    route: "/students/[id]",
    ...{ email: "asha@example.com" },
  });
  const line = String(spy.mock.calls[0]?.[0]);
  expect(line).not.toContain("asha");
  expect(JSON.parse(line)).toMatchObject({
    level: "error",
    event: "save_failed",
    route: "/students/[id]",
    error: { cause: { code: "23505", constraint: "users_email_unique" } },
  });
});

it("a database error from any copy of the library loses the values it quotes", () => {
  const values = ["private.person@example.com"];
  const error = Object.assign(new Error(`Failed query\nparams: ${values}`), {
    query: "select",
    params: values,
    cause: Object.assign(new Error(`Key (email)=(${values})`), {
      code: "23505",
      detail: `${values}`,
    }),
  });
  const safe = withoutValues(error);
  expect(inspect(safe, { depth: 9 })).not.toContain("private.person");
  expect(safe).toMatchObject({ cause: { code: "23505" } });
  const other = new Error("unrelated");
  expect(withoutValues(other)).toBe(other);
});

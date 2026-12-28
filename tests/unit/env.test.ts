import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

describe("environment check", () => {
  it("accepts a PostgreSQL address", () => {
    const DATABASE_URL = "postgresql://app:x@127.0.0.1:5434/welltalk_dev";
    expect(parseEnv({ DATABASE_URL })).toEqual({ DATABASE_URL });
  });

  it.each([undefined, "", "hunter2", "https://user:hunter2@example.com"])(
    "names the setting but never prints its value: %s",
    (DATABASE_URL) => {
      let message = "";
      try {
        parseEnv({ DATABASE_URL });
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message).toContain("DATABASE_URL");
      expect(message).not.toContain("hunter2");
    },
  );
});

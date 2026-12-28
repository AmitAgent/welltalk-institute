import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

const GOOD = {
  DATABASE_URL: "postgresql://app:x@127.0.0.1:5434/welltalk_dev",
  AUTH_SECRET: "x".repeat(32),
  APP_URL: "http://localhost:3000",
  INSTITUTE_ID: "00000000-0000-4000-8000-000000000100",
};

describe("environment check", () => {
  it("accepts complete settings, with or without a proxy header", () => {
    const complete = {
      ...GOOD,
      TIME_ZONE: "Asia/Kolkata",
      FILES_FOLDER: ".files",
      AI_TEXT_PROVIDER: "off",
      AI_UNDER_18: "blocked",
      SAMPLE_DATA: "no",
    };
    expect(parseEnv(GOOD)).toEqual(complete);
    const withProxy = { ...complete, CLIENT_IP_HEADER: "x-real-ip" };
    expect(parseEnv(withProxy)).toEqual(withProxy);
  });

  it.each([
    ["DATABASE_URL", undefined],
    ["DATABASE_URL", ""],
    ["DATABASE_URL", "hunter2"],
    ["DATABASE_URL", "https://user:hunter2@example.com"],
    ["AUTH_SECRET", undefined],
    ["AUTH_SECRET", "hunter2"],
    ["APP_URL", "http://hunter2.example.com"],
    ["INSTITUTE_ID", "hunter2"],
    ["TIME_ZONE", "hunter2"],
  ])("names %s but never prints its value: %s", (name, value) => {
    let message = "";
    try {
      parseEnv({ ...GOOD, [name]: value });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain(name);
    expect(message).not.toContain("hunter2");
  });
});

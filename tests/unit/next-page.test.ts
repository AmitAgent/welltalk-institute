import { expect, it } from "vitest";
import { nextPage } from "@/lib/next-page";

const GOOD = "/feedback/00000000-0000-4000-8000-000000000100";
it("leads only to a feedback link", () => {
  expect(nextPage(GOOD)).toBe(GOOD);
  for (const bad of [
    undefined,
    [GOOD],
    "/",
    "/director",
    "//evil.example",
    "https://evil.example",
    `https://evil.example${GOOD}`,
    `/${GOOD}`,
    `${GOOD}/..`,
    `${GOOD}\n`,
    `${GOOD}?next=//evil.example`,
    "/feedback/1",
  ])
    expect(nextPage(bad), String(bad)).toBeNull();
});

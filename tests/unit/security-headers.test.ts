import { expect, it } from "vitest";
import { contentSecurityPolicy, fixedHeaders } from "@/lib/security-headers";

const live = { development: false, https: true };

it("allows no script without the nonce, no other site and no frame", () => {
  const policy = contentSecurityPolicy("abc", live);
  const script = policy.split("; ").find((p) => p.startsWith("script-src"));
  expect(script).toBe("script-src 'self' 'nonce-abc' 'strict-dynamic'");
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).toContain("upgrade-insecure-requests");
  expect(policy).not.toMatch(/https?:|\*|unsafe-eval/);
});

it("asks for HTTPS only where there is HTTPS, and is looser only for the development server", () => {
  const local = { development: false, https: false };
  expect(fixedHeaders(live)).toHaveProperty("Strict-Transport-Security");
  expect(fixedHeaders(local)).not.toHaveProperty("Strict-Transport-Security");
  expect(contentSecurityPolicy("abc", local)).not.toContain("upgrade");
  expect(
    contentSecurityPolicy("abc", { ...local, development: true }),
  ).toContain("unsafe-eval");
});

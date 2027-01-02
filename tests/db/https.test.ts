import { randomUUID } from "node:crypto";
import { afterAll, expect, it } from "vitest";
import { getDatabase } from "@/db";
import { getAuth, sentSessionCookie } from "@/modules/identity/auth";
import { redeemLink } from "@/modules/identity/links";
import { createPerson } from "@/modules/people";
import { from, newEmail, PASSWORD, tokenOf } from "./logins";
import { addMember, createInstitute } from "./world";

// Read when first used, so this file runs as a server with a real address would.
process.env.APP_URL = "https://welltalk.example";
afterAll(() => getDatabase().close());

it("behind HTTPS every sign-in cookie is Secure, HttpOnly and SameSite", async () => {
  const { tenantId } = await createInstitute(
    undefined,
    process.env.INSTITUTE_ID,
  );
  const director = await addMember(tenantId, ["director"], "Director");
  const email = newEmail();
  const { link } = await createPerson(director, {
    name: "Teacher",
    email,
    roles: ["teacher"],
  });
  expect(link!.url).toMatch(/^https:\/\/welltalk\.example\//);
  expect(
    await redeemLink("invitation", tokenOf(link), PASSWORD, from()),
  ).toMatchObject({ ok: true });
  const { headers } = await getAuth().api.signInEmail({
    body: { email, password: PASSWORD },
    headers: from("", randomUUID()),
    returnHeaders: true,
  });
  const cookies = headers.getSetCookie();
  expect(cookies.length).toBeGreaterThan(0);
  for (const cookie of cookies) {
    expect(cookie).toMatch(/^__Secure-welltalk\./);
    expect(cookie).toMatch(/; Secure/i);
    expect(cookie).toMatch(/; HttpOnly/i);
    expect(cookie).toMatch(/; SameSite=Lax/i);
    expect(cookie).not.toMatch(/; Domain=/i);
  }
  expect(
    sentSessionCookie(from(cookies.map((c) => c.split(";")[0]).join("; "))),
  ).toBe(true);
});

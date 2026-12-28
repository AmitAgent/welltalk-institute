import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect } from "vitest";
import { getDatabase } from "@/db";
import { sessions, type Role } from "@/db/schema";
import type { Access } from "@/modules/access";
import { resolveAccess } from "@/modules/access/resolve";
import { getAuth } from "@/modules/identity/auth";
import { redeemLink } from "@/modules/identity/links";
import { createPerson } from "@/modules/people";

export const PASSWORD = "a long sample password";
export const NEW_PASSWORD = "another sample password";

/** Each request comes from its own address, so the loose limit never meets the strict one by accident. */
export const from = (cookie = "", address: string = randomUUID()) =>
  new Headers({ "x-client-ip": address, cookie });
export const tokenOf = (link: { url: string } | null) =>
  new URL(link!.url).hash.slice(1);
export const newEmail = () => `${randomUUID()}@example.com`;

/** The library's own answer holds the cookies a browser would keep. */
export async function cookieFor(email: string, password = PASSWORD) {
  const { headers } = await getAuth().api.signInEmail({
    body: { email, password },
    headers: from(),
    returnHeaders: true,
  });
  return headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}
export const accessWith = (cookie: string) => resolveAccess(from(cookie));

export const sessionsOf = async (userId: string) =>
  (
    await getDatabase()
      .logins.select()
      .from(sessions)
      .where(eq(sessions.userId, userId))
  ).length;

/** Details of a student who may sign in without anyone's consent. */
export const ADULT = { phone: "0000000000", dateOfBirth: "1990-05-17" };

/** Someone invited by this Director who has chosen a password. */
export async function joinAs(director: Access, roles: Role[] = ["student"]) {
  const email = newEmail();
  const { id, link } = await createPerson(director, {
    name: "Sample Person",
    email,
    roles,
    ...ADULT,
  });
  expect(
    await redeemLink("invitation", tokenOf(link), PASSWORD, from()),
  ).toEqual({ ok: true, email });
  return { id, email };
}

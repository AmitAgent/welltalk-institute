import { createHash, randomUUID } from "node:crypto";
import { inspect } from "node:util";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDatabase } from "@/db";
import { createDatabase, type AppDatabase } from "@/db/database";
import {
  accessLinks,
  auditLogs,
  memberships,
  sessions,
  users,
  type Role,
} from "@/db/schema";
import type { Access } from "@/modules/access";
import { resolveAccess } from "@/modules/access/resolve";
import {
  changePassword,
  confirmTwoFactor,
  renewBackupCodes,
  startTwoFactor,
} from "@/modules/identity/account";
import { getAuth } from "@/modules/identity/auth";
import {
  createFirstDirector,
  recoverDirector,
} from "@/modules/identity/director-scripts";
import { LIMITS } from "@/modules/identity/limits";
import { checkLink, redeemLink } from "@/modules/identity/links";
import { signIn, signInWithCode } from "@/modules/identity/sign-in";
import {
  createInvitation,
  createPerson,
  createResetLink,
  listPeople,
  readPerson,
  removeAccess,
  restoreAccess,
} from "@/modules/people";
import { totpFrom } from "../totp";
import { createInstitute, ownerUrl } from "./world";

const tenantId = process.env.INSTITUTE_ID!;
const PASSWORD = "a long sample password";
const NEW_PASSWORD = "another sample password";
let owner: AppDatabase;
let director: Access;

/** Each request comes from its own address, so the loose limit never meets the strict one by accident. */
const from = (cookie = "", address: string = randomUUID()) =>
  new Headers({ "x-client-ip": address, cookie });
const tokenOf = (link: { url: string } | null) =>
  new URL(link!.url).hash.slice(1);
const hashOf = (token: string) =>
  createHash("sha256").update(token).digest("hex");
const newEmail = () => `${randomUUID()}@example.com`;

/** The library's own answer holds the cookies a browser would keep. */
async function cookieFor(email: string, password = PASSWORD) {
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
const accessWith = (cookie: string) => resolveAccess(from(cookie));

async function join(roles: Role[] = ["student"]) {
  const email = newEmail();
  const { id, link } = await createPerson(director, {
    name: "Sample Person",
    email,
    roles,
  });
  expect(
    await redeemLink("invitation", tokenOf(link), PASSWORD, from()),
  ).toEqual({ ok: true, email });
  return { id, email };
}

const audited = async (id: string) =>
  getDatabase().withTenant(tenantId, async ({ tx }) => {
    const rows = await tx
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.resourceId, id))
      .orderBy(auditLogs.createdAt);
    return rows.map((row) => row.action);
  });

let directorEmail: string;
let directorUri: string;
let backupCodes: string[];

beforeAll(async () => {
  owner = createDatabase(ownerUrl(), 2);
  directorEmail = newEmail();
  const link = await createFirstDirector(owner, tenantId, {
    name: "Sample Director",
    email: directorEmail,
    instituteName: "Sample institute",
  });
  await redeemLink("invitation", tokenOf(link), PASSWORD, from());

  const cookie = await cookieFor(directorEmail);
  const other = await cookieFor(directorEmail);
  const locked = (await accessWith(cookie))!;
  expect(locked.needsTwoFactor).toBe(true);
  expect(locked.permissions.size).toBe(0);
  await expect(listPeople(locked)).rejects.toThrow("forbidden");

  const start = await startTwoFactor(locked, PASSWORD, from(cookie));
  if (!start.ok) throw new Error(start.why);
  directorUri = start.uri;
  backupCodes = start.backupCodes;
  expect((await accessWith(cookie))!.needsTwoFactor).toBe(true);
  expect(await confirmTwoFactor(locked, "000000", from(cookie))).toEqual({
    ok: false,
    why: "wrong",
  });
  expect(
    await confirmTwoFactor(locked, totpFrom(directorUri), from(cookie)),
  ).toEqual({ ok: true });
  expect(await accessWith(cookie)).toBeNull();
  expect(await accessWith(other)).toBeNull();
  // Exactly one session is left: the new one this browser received.
  expect(await sessionsOf(locked.userId)).toBe(1);
  director = {
    ...locked,
    needsTwoFactor: false,
    permissions: new Set([
      "home.director",
      "people.read",
      "people.create",
      "people.invite",
      "people.reset_password",
      "people.change_access",
    ]),
  };
});
afterAll(async () => {
  await Promise.all([owner?.close(), getDatabase().close()]);
});

const sessionsOf = async (userId: string) =>
  (
    await getDatabase()
      .logins.select()
      .from(sessions)
      .where(eq(sessions.userId, userId))
  ).length;

describe("the first Director", () => {
  it("cannot be created twice", async () => {
    await expect(
      createFirstDirector(owner, tenantId, {
        name: "Another",
        email: newEmail(),
      }),
    ).rejects.toThrow(/already has a Director/);
  });

  it("needs the institute's name when it does not exist, and leaves nothing behind", async () => {
    await expect(
      createFirstDirector(owner, randomUUID(), {
        name: "Another",
        email: newEmail(),
      }),
    ).rejects.toThrow(/does not exist yet/);
  });

  it("gets a new link, and only the newest works", async () => {
    const other = randomUUID();
    const input = {
      name: "Another",
      email: newEmail(),
      instituteName: "Another sample",
    };
    await createFirstDirector(owner, other, input);
    await createFirstDirector(owner, other, input);
    const links = await owner.withTenant(other, ({ tx }) =>
      tx.select().from(accessLinks),
    );
    expect(links.filter((link) => !link.revokedAt)).toHaveLength(1);
    expect(links).toHaveLength(2);
  });
});

describe("invitations", () => {
  it("store only a hash, last 7 days, and keep the token out of the address a server sees", async () => {
    const { id, link } = await createPerson(director, {
      name: "Sample Person",
      email: newEmail(),
      roles: ["student"],
    });
    const url = new URL(link!.url);
    expect(url.pathname + url.search).toBe("/invitation");
    const [row] = await getDatabase().withTenant(tenantId, ({ tx }) =>
      tx.select().from(accessLinks).where(eq(accessLinks.membershipId, id)),
    );
    expect(JSON.stringify(row)).not.toContain(tokenOf(link));
    const days = (row!.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeCloseTo(7, 2);
  });

  it("work once, also when two people press at the same moment", async () => {
    const { link } = await createPerson(director, {
      name: "Sample Person",
      email: newEmail(),
      roles: ["student"],
    });
    const results = await Promise.all(
      [PASSWORD, NEW_PASSWORD].map((password) =>
        redeemLink("invitation", tokenOf(link), password, from()),
      ),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.find((result) => !result.ok)).toEqual({
      ok: false,
      why: "used",
    });
    expect(await checkLink("invitation", tokenOf(link), from())).toEqual({
      ok: false,
      why: "used",
    });
  });

  it("stop working after 7 days", async () => {
    const { link } = await createPerson(director, {
      name: "Sample Person",
      email: newEmail(),
      roles: ["student"],
    });
    const { id } = await getDatabase().withTenant(tenantId, async ({ tx }) => {
      const [row] = await tx
        .update(accessLinks)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(accessLinks.tokenHash, hashOf(tokenOf(link))))
        .returning({ id: accessLinks.membershipId });
      return row!;
    });
    expect(
      await redeemLink("invitation", tokenOf(link), PASSWORD, from()),
    ).toEqual({ ok: false, why: "expired" });
    expect((await readPerson(director, id)).status).toBe("invitation_expired");
  });

  it("are cancelled by a newer one, and cannot be used as a reset link", async () => {
    const { id, link } = await createPerson(director, {
      name: "Sample Person",
      email: newEmail(),
      roles: ["student"],
    });
    const newer = await createInvitation(director, id);
    expect(await checkLink("invitation", tokenOf(link), from())).toEqual({
      ok: false,
      why: "cancelled",
    });
    expect(await checkLink("password_reset", tokenOf(newer), from())).toEqual({
      ok: false,
      why: "unknown",
    });
    expect((await checkLink("invitation", tokenOf(newer), from())).ok).toBe(
      true,
    );
  });

  it("cannot reset an active account, by any route", async () => {
    const { id, email } = await join();
    await expect(createInvitation(director, id)).rejects.toThrow(
      /already has a login/,
    );
    // Even an open invitation left in the table does nothing to a person who has a login.
    await getDatabase().withTenant(tenantId, ({ tx }) =>
      tx.insert(accessLinks).values({
        tenantId,
        membershipId: id,
        purpose: "invitation",
        tokenHash: hashOf("x".repeat(43)),
        expiresAt: new Date(Date.now() + 60_000),
      }),
    );
    expect(
      await redeemLink("invitation", "x".repeat(43), NEW_PASSWORD, from()),
    ).toEqual({ ok: false, why: "used" });
    expect(await signIn({ email, password: PASSWORD }, from())).toBe(
      "signed_in",
    );
  });

  it("never take over a login that already uses the email elsewhere", async () => {
    const elsewhere = await createInstitute();
    const [login] = await getDatabase()
      .logins.select()
      .from(users)
      .where(eq(users.id, elsewhere.userId));
    const { link } = await createPerson(director, {
      name: "Sample Person",
      email: login!.email,
      roles: ["student"],
    });
    expect(
      await redeemLink("invitation", tokenOf(link), PASSWORD, from()),
    ).toEqual({ ok: false, why: "email_taken" });
    // Nothing was half done: the link is still open.
    expect((await checkLink("invitation", tokenOf(link), from())).ok).toBe(
      true,
    );
  });
});

describe("people", () => {
  it("can have a record and no login without an email, and be invited later", async () => {
    const { id, link } = await createPerson(director, {
      name: "Sample Student",
      email: "",
      roles: ["student"],
    });
    expect(link).toBeNull();
    expect(await readPerson(director, id)).toMatchObject({
      email: null,
      status: "no_login",
    });
    await expect(createInvitation(director, id)).rejects.toThrow(/email/);
    await createInvitation(director, id, newEmail());
    expect((await readPerson(director, id)).status).toBe("invited");
    expect(await audited(id)).toEqual([
      "person.created",
      "person.changed",
      "invitation.created",
    ]);
  });

  it("have one email each, and a Director must have one", async () => {
    const { email } = await join();
    await expect(
      createPerson(director, {
        name: "Copy",
        email: email.toUpperCase(),
        roles: ["student"],
      }),
    ).rejects.toThrow(/already uses this email/);
    await expect(
      createPerson(director, { name: "D", email: "", roles: ["director"] }),
    ).rejects.toThrow(/needs an email/);
  });

  it("in another institute are not found", async () => {
    const elsewhere = await createInstitute();
    for (const work of [
      readPerson,
      createInvitation,
      createResetLink,
      removeAccess,
      restoreAccess,
    ])
      await expect(work(director, elsewhere.membershipId)).rejects.toThrow(
        "not_found",
      );
    await expect(readPerson(director, "not-an-id")).rejects.toThrow(
      "not_found",
    );
  });

  it("refuse every service to a teacher and a student", async () => {
    const target = await join();
    for (const role of ["teacher", "student"] as const) {
      const { email } = await join([role]);
      const access = (await accessWith(await cookieFor(email)))!;
      expect(access.roles).toEqual([role]);
      await expect(readPerson(access, target.id)).rejects.toThrow("not_found");
      await expect(listPeople(access)).rejects.toThrow("forbidden");
      const input = { name: "X", email: "", roles: ["student"] };
      await expect(createPerson(access, input)).rejects.toThrow("forbidden");
      for (const work of [
        createInvitation,
        createResetLink,
        removeAccess,
        restoreAccess,
      ])
        await expect(work(access, target.id)).rejects.toThrow("forbidden");
      await expect(startTwoFactor(access, PASSWORD, from())).rejects.toThrow(
        "forbidden",
      );
    }
    expect((await readPerson(director, target.id)).status).toBe("active");
  });
});

describe("removing access", () => {
  it("ends sessions and open links at once, and refuses a new sign-in", async () => {
    const { id, email } = await join(["teacher"]);
    const cookie = await cookieFor(email);
    const reset = await createResetLink(director, id);
    expect((await accessWith(cookie))?.membershipId).toBe(id);

    await removeAccess(director, id);
    expect(await accessWith(cookie)).toBeNull();
    expect(await signIn({ email, password: PASSWORD }, from())).toBe(
      "access_ended",
    );
    expect(await signIn({ email, password: "wrong password" }, from())).toBe(
      "wrong",
    );
    expect(
      await redeemLink("password_reset", tokenOf(reset), PASSWORD, from()),
    ).toEqual({ ok: false, why: "cancelled" });

    await restoreAccess(director, id);
    expect(await accessWith(cookie)).toBeNull();
    expect(await signIn({ email, password: PASSWORD }, from())).toBe(
      "signed_in",
    );
    expect(await audited(id)).toEqual(
      expect.arrayContaining(["access.removed", "access.restored"]),
    );
  });

  it("blocks a request even if a session is left over", async () => {
    const { id, email } = await join();
    const cookie = await cookieFor(email);
    await getDatabase().withTenant(tenantId, ({ tx }) =>
      tx
        .update(memberships)
        .set({ endedAt: new Date() })
        .where(eq(memberships.id, id)),
    );
    expect(await accessWith(cookie)).toBeNull();
  });

  it("is refused for yourself, and two Directors cannot remove each other at once", async () => {
    await expect(removeAccess(director, director.membershipId)).rejects.toThrow(
      /your own access/,
    );
    const [one, two] = await Promise.all([
      join(["director"]),
      join(["director"]),
    ]);
    const as = (id: string) => ({ ...director, membershipId: id });
    const results = await Promise.allSettled([
      removeAccess(as(one.id), two.id),
      removeAccess(as(two.id), one.id),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
  });
});

describe("the last Director who can sign in", () => {
  it("can never be removed, not by themselves, by others, or while another is only invited", async () => {
    // The other Directors that earlier tests added leave first.
    for (const person of await listPeople(director))
      if (
        person.id !== director.membershipId &&
        person.roles.includes("director") &&
        person.status !== "removed"
      )
        await removeAccess(director, person.id);
    await createPerson(director, {
      name: "Only Invited",
      email: newEmail(),
      roles: ["director"],
    });
    const last = director.membershipId;
    await expect(removeAccess(director, last)).rejects.toThrow(
      /your own access/,
    );
    // Someone whose permission was correct a moment ago: the rule must hold without the "not yourself" rule.
    const teacher = await join(["teacher"]);
    const stale = { ...director, membershipId: teacher.id };
    await expect(removeAccess(stale, last)).rejects.toThrow(
      /only Director who can sign in/,
    );
    expect((await readPerson(director, last)).status).toBe("active");

    // With a second active Director the same request is allowed for that one, and then the rule holds again.
    const second = await join(["director"]);
    await removeAccess(stale, second.id);
    await expect(removeAccess(stale, last)).rejects.toThrow(/only Director/);
  });

  it("remains when all are removed at the same moment", async () => {
    const teacher = await join(["teacher"]);
    const stale = { ...director, membershipId: teacher.id };
    const others = [await join(["director"]), await join(["director"])];
    const ids = [director.membershipId, ...others.map((other) => other.id)];
    const results = await Promise.allSettled(
      ids.map((id) => removeAccess(stale, id)),
    );
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    const active = (await listPeople(director)).filter(
      (p) => p.status === "active" && p.roles.includes("director"),
    );
    expect(active).toHaveLength(1);
    // Puts the Director of this file back for the tests that follow.
    await restoreAccess(stale, director.membershipId);
  });
});

describe("reset links", () => {
  it("are recorded, work once, and end the person's sessions when used", async () => {
    const { id, email } = await join();
    const cookie = await cookieFor(email);
    const link = await createResetLink(director, id);
    // Making the link changes nothing yet.
    expect(await accessWith(cookie)).not.toBeNull();
    expect(await signIn({ email, password: PASSWORD }, from())).toBe(
      "signed_in",
    );
    expect(
      await redeemLink("password_reset", tokenOf(link), NEW_PASSWORD, from()),
    ).toEqual({ ok: true, email });
    expect(await accessWith(cookie)).toBeNull();
    expect(await signIn({ email, password: PASSWORD }, from())).toBe("wrong");
    expect(await signIn({ email, password: NEW_PASSWORD }, from())).toBe(
      "signed_in",
    );
    expect(
      await redeemLink("password_reset", tokenOf(link), PASSWORD, from()),
    ).toEqual({ ok: false, why: "used" });
    expect(await audited(id)).toEqual([
      "person.created",
      "invitation.created",
      "invitation.accepted",
      "password_reset.link_created",
      "password_reset.used",
    ]);
  });

  it("are refused for another Director", async () => {
    const other = await join(["director", "teacher"]);
    await expect(createResetLink(director, other.id)).rejects.toThrow(
      /only be reset on the server/,
    );
  });
});

describe("limits", () => {
  it("are strict for one account, whether or not it exists, and loose for one address", async () => {
    const { email } = await join();
    const classroom = randomUUID();
    for (const name of [email, newEmail()]) {
      for (let attempt = 0; attempt < LIMITS.account; attempt++)
        expect(
          await signIn(
            { email: name, password: "wrong password" },
            from("", classroom),
          ),
        ).toBe("wrong");
      expect(
        await signIn({ email: name, password: PASSWORD }, from("", classroom)),
      ).toBe("limited");
    }
    // Someone else on the same Wi-Fi is not affected.
    const neighbour = await join();
    expect(
      await signIn(
        { email: neighbour.email, password: PASSWORD },
        from("", classroom),
      ),
    ).toBe("signed_in");
  });

  it("hold when many tries arrive together", async () => {
    const { email } = await join();
    const results = await Promise.all(
      Array.from({ length: 12 }, () =>
        signIn({ email, password: "wrong password" }, from()),
      ),
    );
    expect(results.filter((r) => r === "wrong")).toHaveLength(LIMITS.account);
  });

  it("start again after 15 minutes", async () => {
    const { email } = await join();
    for (let attempt = 0; attempt <= LIMITS.account; attempt++)
      await signIn({ email, password: "wrong password" }, from());
    expect(await signIn({ email, password: PASSWORD }, from())).toBe("limited");
    await getDatabase().logins.execute(
      "update rate_limits set window_started_at = now() - interval '16 minutes'",
    );
    expect(await signIn({ email, password: PASSWORD }, from())).toBe(
      "signed_in",
    );
  });

  it("stop one address after its larger number of tries", async () => {
    const address = randomUUID();
    const results: string[] = [];
    for (let attempt = 0; attempt <= LIMITS.address; attempt++) {
      const check = await checkLink(
        "invitation",
        "nonsense",
        from("", address),
      );
      results.push(check.ok ? "ok" : check.why);
    }
    expect(results.filter((r) => r === "unknown")).toHaveLength(LIMITS.address);
    expect(results.at(-1)).toBe("limited");
  });

  it("apply to the current password as well", async () => {
    const { email } = await join();
    const cookie = await cookieFor(email);
    const access = (await accessWith(cookie))!;
    const attempt = (currentPassword: string) =>
      changePassword(
        access,
        { currentPassword, newPassword: NEW_PASSWORD },
        from(cookie),
      );
    for (let n = 0; n < LIMITS.confirm; n++)
      expect(await attempt("wrong password")).toEqual({
        ok: false,
        why: "wrong",
      });
    expect(await attempt(PASSWORD)).toEqual({ ok: false, why: "limited" });
  });
});

describe("sessions", () => {
  it("end after 7 days for a student, counted from sign-in", async () => {
    const { email } = await join();
    const cookie = await cookieFor(email);
    const { userId } = (await accessWith(cookie))!;
    const { logins } = getDatabase();
    const [row] = await logins
      .select()
      .from(sessions)
      .where(eq(sessions.userId, userId));
    expect(
      (row!.expiresAt.getTime() - row!.createdAt.getTime()) / 86_400_000,
    ).toBeCloseTo(7, 2);
    expect(row).toMatchObject({ ipAddress: null, userAgent: null });
    await logins
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.userId, userId));
    expect(await accessWith(cookie)).toBeNull();
  });

  it("end after 1 day for a Director, also one who teaches, however the session was opened", async () => {
    const daysLeft = async (userId: string) =>
      (
        await getDatabase()
          .logins.select()
          .from(sessions)
          .where(eq(sessions.userId, userId))
      ).map((row) => (row.expiresAt.getTime() - Date.now()) / 86_400_000);
    const { email } = await join(["director", "teacher"]);
    const cookie = await cookieFor(email);
    const access = (await accessWith(cookie))!;
    expect(await daysLeft(access.userId)).toEqual([expect.closeTo(1, 2)]);
    // Turning on two-factor, and then signing in with a code, open sessions in two other ways.
    const start = await startTwoFactor(access, PASSWORD, from(cookie));
    if (!start.ok) throw new Error(start.why);
    await confirmTwoFactor(access, totpFrom(start.uri), from(cookie));
    expect(await daysLeft(access.userId)).toEqual([expect.closeTo(1, 2)]);
    await signInWithCode(
      { code: totpFrom(start.uri), backup: false },
      from(await cookieFor(email)),
    );
    expect(await daysLeft(access.userId)).toEqual([
      expect.closeTo(1, 2),
      expect.closeTo(1, 2),
    ]);
  });

  it("elsewhere end when the password changes", async () => {
    const { email } = await join();
    const [here, there] = [await cookieFor(email), await cookieFor(email)];
    const access = (await accessWith(here))!;
    expect(
      await changePassword(
        access,
        { currentPassword: PASSWORD, newPassword: NEW_PASSWORD },
        from(here),
      ),
    ).toEqual({ ok: true });
    expect(await accessWith(there)).toBeNull();
    expect(await sessionsOf(access.userId)).toBe(1);
  });

  it("are not opened by a changed cookie", async () => {
    const { email } = await join();
    const cookie = await cookieFor(email);
    expect(await accessWith(cookie.replace(/=./, "=_"))).toBeNull();
  });
});

describe("two-factor", () => {
  const pending = () => cookieFor(directorEmail);

  it("holds back the session until the code is right", async () => {
    expect(
      await signIn({ email: directorEmail, password: PASSWORD }, from()),
    ).toBe("needs_code");
    const cookie = await pending();
    expect(await accessWith(cookie)).toBeNull();
    const enter = (code: string, backup = false) =>
      signInWithCode({ code, backup }, from(cookie));
    expect(await enter("000000")).toBe("wrong");
    expect(await enter(totpFrom(directorUri))).toBe("signed_in");
    expect(await enter(totpFrom(directorUri))).toBe("start_again");
  });

  it("accepts a backup code once, and records it", async () => {
    const enter = async () =>
      signInWithCode(
        { code: backupCodes[0]!, backup: true },
        from(await pending()),
      );
    expect(await enter()).toBe("signed_in");
    expect(await enter()).toBe("wrong");
    expect(await audited(director.membershipId)).toContain(
      "two_factor.backup_code_used",
    );
  });

  it("gives new backup codes for the password, and the old ones stop working", async () => {
    const { headers } = await getAuth().api.verifyTOTP({
      body: { code: totpFrom(directorUri) },
      headers: from(await pending()),
      returnHeaders: true,
    });
    const signedIn = from(headers.getSetCookie().join("; "));
    expect(
      await renewBackupCodes(director, "wrong password", signedIn),
    ).toEqual({ ok: false, why: "wrong" });
    const renewed = await renewBackupCodes(director, PASSWORD, signedIn);
    if (!renewed.ok) throw new Error(renewed.why);
    const enter = async (code: string) =>
      signInWithCode({ code, backup: true }, from(await pending()));
    expect(await enter(backupCodes[1]!)).toBe("wrong");
    expect(await enter(renewed.backupCodes[0]!)).toBe("signed_in");
  });

  it("locks after five wrong codes, even across new sign-ins", async () => {
    // The count starts from zero after a right code.
    await signInWithCode(
      { code: totpFrom(directorUri), backup: false },
      from(await pending()),
    );
    for (let n = 0; n < 5; n++)
      await signInWithCode(
        { code: "000000", backup: false },
        from(await pending()),
      );
    expect(
      await signInWithCode(
        { code: totpFrom(directorUri), backup: false },
        from(await pending()),
      ),
    ).toBe("limited");
  });

  it("is removed only by the script, which is recorded and signs the Director out", async () => {
    const before = await sessionsOf(director.userId);
    expect(before).toBeGreaterThan(0);
    const link = await recoverDirector(owner, tenantId, {
      email: directorEmail,
      twoFactor: true,
      password: true,
    });
    expect(await sessionsOf(director.userId)).toBe(0);
    expect(await audited(director.membershipId)).toEqual(
      expect.arrayContaining([
        "two_factor.enabled",
        "two_factor.removed_by_script",
        "password_reset.link_created",
      ]),
    );
    expect(
      await redeemLink("password_reset", tokenOf(link), NEW_PASSWORD, from()),
    ).toEqual({ ok: true, email: directorEmail });
    const access = await accessWith(
      await cookieFor(directorEmail, NEW_PASSWORD),
    );
    // Back to the start: signed in, and nothing allowed until two-factor is on again.
    expect(access).toMatchObject({ needsTwoFactor: true });
    expect(access!.permissions.size).toBe(0);
  });

  it("script refuses anyone who is not a Director", async () => {
    await expect(
      recoverDirector(owner, tenantId, {
        email: newEmail(),
        twoFactor: true,
        password: false,
      }),
    ).rejects.toThrow(/No Director/);
  });
});

it("a database error never carries the values it was about", async () => {
  const secret = "Sample Private Name";
  const error = (await getDatabase()
    .withTenant(tenantId, ({ tx }) =>
      tx.insert(memberships).values({ tenantId, name: secret, email: "UPPER" }),
    )
    .catch((e: unknown) => e)) as Error;
  expect(inspect(error, { depth: 9 })).not.toMatch(/Sample Private|UPPER/);
  expect(error).toMatchObject({
    cause: { constraint: "memberships_email_check" },
  });
});

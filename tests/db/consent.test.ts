import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDatabase } from "@/db";
import { addDays } from "@/lib/dates";
import { today } from "@/lib/today";
import type { Access } from "@/modules/access";
import { checkLink, redeemLink } from "@/modules/identity/links";
import { signIn } from "@/modules/identity/sign-in";
import {
  createInvitation,
  createPerson,
  createResetLink,
  editPerson,
  listConsents,
  readPerson,
  recordConsent,
  withdrawConsent,
} from "@/modules/people";
import {
  CONSENT_WORDINGS,
  CURRENT_WORDING,
} from "@/modules/people/consent-wording";
import {
  accessWith,
  ADULT,
  cookieFor,
  from,
  joinAs,
  newEmail,
  PASSWORD,
  sessionsOf,
  tokenOf,
} from "./logins";
import {
  addMember,
  auditedActions,
  connect,
  createInstitute,
  ownerUrl,
  type Institute,
} from "./world";

const tenantId = process.env.INSTITUTE_ID!;
let elsewhere: Institute;
let director: Access;

const CHILD = {
  phone: "0000000000",
  dateOfBirth: `${Number(today().slice(0, 4)) - 15}-01-31`,
  guardianName: "Sample Parent",
  guardianPhone: "0000000001",
};
const consent = {
  guardianName: "Sample Parent",
  relationship: "mother",
  method: "signed_form",
  happenedOn: today(),
};
const give = (id: string, change: object = {}, as = director) =>
  recordConsent(as, id, {
    ...consent,
    wordingVersion: CURRENT_WORDING,
    ...change,
  });
const withdraw = (id: string, change: object = {}, as = director) =>
  withdrawConsent(as, id, { ...consent, ...change });

async function addStudent(details: object = CHILD) {
  const email = newEmail();
  const person = await createPerson(director, {
    name: "Sample Student",
    email,
    roles: ["student"],
    phone: "0000000000",
    ...details,
  });
  return { ...person, email };
}
const edit = (id: string, email: string, details: object) =>
  editPerson(director, id, {
    name: "Sample Student",
    email,
    roles: ["student"],
    phone: "0000000000",
    ...details,
  });
/** A student under 18 with consent, a login and an open session. */
async function joinedChild() {
  const { id, email } = await addStudent();
  await give(id);
  const link = await createInvitation(director, id);
  expect(
    await redeemLink("invitation", tokenOf(link), PASSWORD, from()),
  ).toEqual({ ok: true, email });
  return { id, email, cookie: await cookieFor(email) };
}

beforeAll(async () => {
  elsewhere = await createInstitute();
  await createInstitute(undefined, tenantId);
  director = await addMember(tenantId, ["director"], "Sample Director");
});
afterAll(() => getDatabase().close());

describe("before age and consent are recorded", () => {
  it("a student without a date of birth, or under 18, gets no invitation", async () => {
    for (const [details, needs] of [
      [{}, "birth_date"],
      [CHILD, "consent"],
    ] as const) {
      const { id, link, needs: missing } = await addStudent(details);
      expect(link).toBeNull();
      expect(missing).toBe(needs);
      expect(await readPerson(director, id)).toMatchObject({
        needs,
        status: "no_login",
      });
      await expect(createInvitation(director, id)).rejects.toThrow(/first/);
    }
  });

  it("an adult student and a teacher need nothing", async () => {
    expect((await addStudent(ADULT)).link).not.toBeNull();
    const teacher = await createPerson(director, {
      name: "T",
      email: newEmail(),
      roles: ["teacher"],
    });
    expect(teacher.link).not.toBeNull();
  });

  it("consent opens the way, and only then", async () => {
    const { id, email, cookie } = await joinedChild();
    expect((await accessWith(cookie))?.membershipId).toBe(id);
    expect(await signIn({ email, password: PASSWORD }, from())).toBe(
      "signed_in",
    );
  });

  it("an open invitation stops when the date of birth turns out to be under 18", async () => {
    const { id, email, link } = await addStudent(ADULT);
    await edit(id, email, CHILD);
    expect(
      await redeemLink("invitation", tokenOf(link), PASSWORD, from()),
    ).toMatchObject({ ok: false });
    expect((await readPerson(director, id)).status).toBe("no_login");
  });

  it("even an open link left in the table does nothing", async () => {
    const { id } = await addStudent();
    await give(id);
    const link = await createInvitation(director, id);
    // Behind the service's back, as a fault elsewhere might do.
    const owner = await connect(ownerUrl());
    await owner.query("select set_config('app.tenant_id', $1, false)", [
      tenantId,
    ]);
    await owner.query(
      "update student_profiles set date_of_birth = null where membership_id = $1",
      [id],
    );
    await owner.end();
    const refused = { ok: false, why: "not_ready" };
    expect(await checkLink("invitation", tokenOf(link), from())).toEqual(
      refused,
    );
    expect(
      await redeemLink("invitation", tokenOf(link), PASSWORD, from()),
    ).toEqual(refused);
  });
});

describe("a student who already has a login", () => {
  it("is stopped at once when the date of birth is missing, and goes on with the same password when it is added", async () => {
    const { id, email } = await joinAs(director);
    const cookie = await cookieFor(email);
    const { userId } = (await accessWith(cookie))!;
    await edit(id, email, { dateOfBirth: "" });
    expect(await sessionsOf(userId)).toBe(0);
    expect(await signIn({ email, password: PASSWORD }, from())).toBe(
      "not_ready",
    );
    expect(await signIn({ email, password: "wrong password" }, from())).toBe(
      "wrong",
    );
    await expect(createResetLink(director, id)).rejects.toThrow(
      /date of birth first/,
    );
    await edit(id, email, ADULT);
    expect(await signIn({ email, password: PASSWORD }, from())).toBe(
      "signed_in",
    );
  });

  it("withdrawing consent ends sessions and links, and a new consent opens them again", async () => {
    const { id, email, cookie } = await joinedChild();
    const { userId } = (await accessWith(cookie))!;
    const reset = await createResetLink(director, id);
    await withdraw(id);
    expect(await sessionsOf(userId)).toBe(0);
    expect(await accessWith(cookie)).toBeNull();
    expect(await signIn({ email, password: PASSWORD }, from())).toBe(
      "not_ready",
    );
    expect(
      await redeemLink("password_reset", tokenOf(reset), PASSWORD, from()),
    ).toMatchObject({ ok: false });
    await give(id);
    expect(await signIn({ email, password: PASSWORD }, from())).toBe(
      "signed_in",
    );
    expect((await listConsents(director, id)).map((c) => c.event)).toEqual([
      "given",
      "withdrawn",
      "given",
    ]);
  });

  it("is refused on the next request even if a session is left over", async () => {
    const { id, cookie } = await joinedChild();
    const owner = await connect(ownerUrl());
    await owner.query("select set_config('app.tenant_id', $1, false)", [
      tenantId,
    ]);
    await owner.query(
      `insert into guardian_consents (tenant_id, membership_id, recorded_by_membership_id, sequence, event,
         guardian_name, relationship, method, happened_on, wording_version)
       values ($1, $2, $2, 2, 'withdrawn', 'x', 'mother', 'in_person', '2026-01-01', 'x')`,
      [tenantId, id],
    );
    await owner.end();
    expect(await accessWith(cookie)).toBeNull();
  });

  it("needs no consent from their 18th birthday", async () => {
    const { id, email } = await addStudent();
    const year = Number(today().slice(0, 4)) - 18;
    // On 29 February the day 18 years ago may not exist; the day before does.
    const eighteen = `${year}${addDays(today(), 0).slice(4)}`.replace(
      "-02-29",
      "-02-28",
    );
    await edit(id, email, { dateOfBirth: eighteen });
    expect((await readPerson(director, id)).needs).toBeNull();
    await expect(give(id)).rejects.toThrow(/18 or older/);
    await edit(id, email, { ...CHILD, dateOfBirth: addDays(eighteen, 1) });
    expect((await readPerson(director, id)).needs).toBe("consent");
  });
});

describe("the consent record", () => {
  it("keeps who, relationship, when, how, the wording and who recorded it", async () => {
    const { id } = await addStudent();
    await give(id, { happenedOn: addDays(today(), -2), method: "phone_call" });
    const [saved] = await listConsents(director, id);
    expect(saved).toMatchObject({
      event: "given",
      guardianName: "Sample Parent",
      relationship: "mother",
      method: "phone_call",
      happenedOn: addDays(today(), -2),
      wordingVersion: CURRENT_WORDING,
      recordedBy: "Sample Director",
    });
    expect(CONSENT_WORDINGS[CURRENT_WORDING]).toMatch(/^PLACEHOLDER/);
    await withdraw(id);
    expect((await listConsents(director, id))[0]).toEqual(saved);
    expect(await auditedActions(tenantId, id)).toEqual([
      "person.created",
      "consent.given",
      "consent.withdrawn",
    ]);
  });

  it("cannot be changed or removed, by the app or by the table owner", async () => {
    const { id } = await addStudent();
    await give(id);
    for (const statement of [
      "update guardian_consents set guardian_name = 'x'",
      "delete from guardian_consents",
      "truncate guardian_consents",
    ]) {
      await expect(
        getDatabase().withTenant(tenantId, ({ tx }) => tx.execute(statement)),
        statement,
      ).rejects.toThrow();
      const owner = await connect(ownerUrl());
      await owner.query("select set_config('app.tenant_id', $1, false)", [
        tenantId,
      ]);
      await expect(owner.query(statement), statement).rejects.toThrow(
        /append-only/,
      );
      await owner.end();
    }
    expect(await listConsents(director, id)).toHaveLength(1);
  });

  it("refuses what cannot be true", async () => {
    const { id } = await addStudent();
    await expect(withdraw(id)).rejects.toThrow(/no consent/);
    for (const [change, message] of [
      [{ happenedOn: addDays(today(), 1) }, /future/],
      [{ happenedOn: "2001-01-01" }, /before the student's birth/],
      [{ guardianName: " " }, /parent's name/],
      [{ relationship: "neighbour" }, /relationship/],
      [{ method: "" }, /Choose how/],
      [{ wordingVersion: "old" }, /wording has changed/],
    ] as const)
      await expect(give(id, change), JSON.stringify(change)).rejects.toThrow(
        message,
      );
    await give(id);
    await expect(give(id)).rejects.toThrow(/already recorded/);
    await expect(
      withdraw(id, { happenedOn: addDays(today(), -1) }),
    ).rejects.toThrow(/before consent/);
    const { id: unknownAge } = await addStudent({});
    await expect(give(unknownAge)).rejects.toThrow(/date of birth first/);
  });

  it("is recorded once when two Directors press at the same moment", async () => {
    const { id } = await addStudent();
    const results = await Promise.allSettled([give(id), give(id), give(id)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("is closed to teachers, students and other institutes", async () => {
    const { id } = await addStudent();
    await give(id);
    for (const role of ["teacher", "student"] as const) {
      const who = await addMember(tenantId, [role]);
      await expect(listConsents(who, id)).rejects.toThrow("not_found");
      await expect(give(id, {}, who)).rejects.toThrow("forbidden");
      await expect(withdraw(id, {}, who)).rejects.toThrow("forbidden");
    }
    await expect(withdraw(elsewhere.membershipId)).rejects.toThrow("not_found");
    expect(await listConsents(director, elsewhere.membershipId)).toEqual([]);
  });
});

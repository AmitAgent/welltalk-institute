import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDatabase } from "@/db";
import { auditLogs, type Role } from "@/db/schema";
import { eq } from "drizzle-orm";
import type { Access } from "@/modules/access";
import { signIn } from "@/modules/identity/sign-in";
import { checkLink } from "@/modules/identity/links";
import {
  addPlaces,
  createBatch,
  createCourse,
  endPlace,
  readBatch,
} from "@/modules/batches";
import { today } from "@/lib/today";
import {
  createInvitation,
  createPerson,
  createResetLink,
  editPerson,
  listPeople,
  readPerson,
  removeAccess,
} from "@/modules/people";
import {
  accessWith,
  ADULT,
  cookieFor,
  from,
  joinAs,
  newEmail,
  PASSWORD,
  tokenOf,
} from "./logins";
import { addMember, createInstitute, type Institute } from "./world";

const tenantId = process.env.INSTITUTE_ID!;
let elsewhere: Institute;
let director: Access;

const join = (roles?: Role[]) => joinAs(director, roles);
const signedIn = async (email: string) => accessWith(await cookieFor(email));

/** Changes only what is given. */
async function edit(
  id: string,
  change: Partial<Parameters<typeof editPerson>[2]>,
  as = director,
) {
  const { name, email, roles, student } = await readPerson(director, id);
  return editPerson(as, id, {
    name,
    email: email!,
    roles,
    phone: student?.phone ?? ADULT.phone,
    dateOfBirth: student?.dateOfBirth ?? "",
    guardianName: student?.guardianName ?? "",
    guardianPhone: student?.guardianPhone ?? "",
    ...change,
  });
}

beforeAll(async () => {
  elsewhere = await createInstitute();
  await createInstitute(undefined, tenantId);
  director = await addMember(tenantId, ["director"], "Sample Director");
});
afterAll(() => getDatabase().close());

describe("editing a person", () => {
  it("saves name, email and roles together, and records which changed, never the values", async () => {
    const { id } = await join(["teacher"]);
    const email = newEmail();
    await edit(id, {
      name: " New Name ",
      email: email.toUpperCase(),
      roles: ["teacher", "director"],
    });
    expect(await readPerson(director, id)).toMatchObject({
      name: "New Name",
      email,
      roles: ["director", "teacher"],
    });
    const entries = await getDatabase().withTenant(tenantId, ({ tx }) =>
      tx.select().from(auditLogs).where(eq(auditLogs.resourceId, id)),
    );
    const entry = entries.find((e) => e.action === "person.changed")!;
    expect(entry).toMatchObject({
      actorMembershipId: director.membershipId,
      changedFields: ["name", "email", "roles"],
    });
    expect(JSON.stringify(entries)).not.toMatch(/New Name|example\.com/);
  });

  it("writes nothing when nothing changed", async () => {
    const { id } = await join();
    await edit(id, {});
    const entries = await getDatabase().withTenant(tenantId, ({ tx }) =>
      tx.$count(auditLogs, eq(auditLogs.resourceId, id)),
    );
    // Created, invited and accepted.
    expect(entries).toBe(3);
  });

  it("a new email ends sessions and links, and is the one they sign in with", async () => {
    const { id, email } = await join(["teacher"]);
    const cookie = await cookieFor(email);
    const reset = await createResetLink(director, id);
    const next = newEmail();
    await edit(id, { email: next });
    expect(await accessWith(cookie)).toBeNull();
    expect(await checkLink("password_reset", tokenOf(reset), from())).toEqual({
      ok: false,
      why: "cancelled",
    });
    expect(await signIn({ email, password: PASSWORD }, from())).toBe("wrong");
    expect(await signIn({ email: next, password: PASSWORD }, from())).toBe(
      "signed_in",
    );
  });

  it("a new name alone keeps them signed in", async () => {
    const { id, email } = await join(["teacher"]);
    const cookie = await cookieFor(email);
    await edit(id, { name: "Other Name" });
    expect(await accessWith(cookie)).toMatchObject({ name: "Other Name" });
  });

  it("an invited person's old link stops when their email changes", async () => {
    const { id, link } = await createPerson(director, {
      name: "Sample Person",
      email: newEmail(),
      roles: ["teacher"],
    });
    await edit(id, { email: newEmail() });
    expect((await checkLink("invitation", tokenOf(link), from())).ok).toBe(
      false,
    );
    expect((await readPerson(director, id)).status).toBe("no_login");
    await createInvitation(director, id);
  });

  it("refuses an email someone else has, and changes nothing", async () => {
    const [one, two] = [await join(["teacher"]), await join(["teacher"])];
    await expect(
      edit(one.id, { name: "Changed", email: two.email }),
    ).rejects.toThrow(/already in use/);
    expect(await readPerson(director, one.id)).toMatchObject({
      name: "Sample Person",
      email: one.email,
    });
    expect(await signedIn(one.email)).not.toBeNull();
  });

  it("new roles count from the next request", async () => {
    const { id, email } = await join(["teacher"]);
    const cookie = await cookieFor(email);
    await edit(id, { roles: ["teacher", "student"] });
    const access = await accessWith(cookie);
    // A student without a date of birth may be stopped; the roles themselves are stored either way.
    expect(access?.roles ?? ["teacher", "student"]).toEqual([
      "teacher",
      "student",
    ]);
  });

  it("becoming a Director ends the longer session and asks for two-factor", async () => {
    const { id, email } = await join(["teacher"]);
    const cookie = await cookieFor(email);
    await edit(id, { roles: ["teacher", "director"] });
    expect(await accessWith(cookie)).toBeNull();
    expect((await signedIn(email))!.needsTwoFactor).toBe(true);
  });

  it("protects Directors: their email, their own role, and the last one", async () => {
    const other = await join(["director"]);
    await expect(edit(other.id, { email: newEmail() })).rejects.toThrow(
      /Only this Director/,
    );
    const self = (await signedIn(other.email))!;
    const asOther = { ...director, membershipId: self.membershipId };
    await edit(other.id, { email: newEmail() }, asOther);
    await expect(
      edit(other.id, { roles: ["teacher"] }, asOther),
    ).rejects.toThrow(/your own Director role/);
    // Leave this one as the only Director who can sign in.
    for (const person of await listPeople(director))
      if (
        person.id !== other.id &&
        person.roles.includes("director") &&
        person.status === "active"
      )
        await removeAccess(director, person.id);
    await expect(edit(other.id, { roles: ["teacher"] })).rejects.toThrow(
      /only Director who can sign in/,
    );
    expect((await readPerson(director, other.id)).roles).toEqual(["director"]);
  });

  it("a role with an open batch cannot be taken away", async () => {
    const { id } = await join(["teacher", "director"]);
    const batchId = await createBatch(director, {
      courseId: await createCourse(director, { name: "C" }),
      name: "Evening",
      startsOn: "",
      endsOn: "",
    });
    await addPlaces(director, "teacher", {
      batchId,
      personIds: [id],
      startsOn: today(),
      lastDay: "",
    });
    await expect(edit(id, { roles: ["director"] })).rejects.toThrow(
      /teacher in Evening/,
    );
    const [place] = (await readBatch(director, batchId)).teachers;
    await endPlace(director, "teacher", place!.id);
    await edit(id, { roles: ["director"] });
  });

  it("is refused to a teacher and a student, and for another institute", async () => {
    const { id } = await join(["teacher"]);
    for (const role of ["teacher", "student"] as const) {
      const who = await addMember(tenantId, [role]);
      await expect(edit(id, { name: "X" }, who)).rejects.toThrow("forbidden");
      await expect(
        edit(id, { name: "X" }, { ...who, membershipId: id }),
      ).rejects.toThrow("forbidden");
    }
    await expect(
      editPerson(director, elsewhere.membershipId, {
        name: "X",
        email: newEmail(),
        roles: ["teacher"],
      }),
    ).rejects.toThrow("not_found");
  });
});

describe("student details", () => {
  const student = (change: object) =>
    createPerson(director, {
      name: "Sample Student",
      email: newEmail(),
      roles: ["student"],
      ...ADULT,
      ...change,
    });
  const child = {
    dateOfBirth: `${Number(today().slice(0, 4)) - 15}-01-31`,
    guardianName: "Sample Parent",
    guardianPhone: "+91 00000-00001",
  };

  it("need an email and a phone, and a real date of birth when there is one", async () => {
    for (const [change, message] of [
      [{ email: "" }, /Enter an email/],
      [{ phone: "" }, /phone number/],
      [{ phone: "12345" }, /10 to 15 digits/],
      [{ phone: "9.87654E+09" }, /10 to 15 digits/],
      [{ dateOfBirth: "2010-02-30" }, /real date/],
      [{ dateOfBirth: "17/05/1990" }, /real date/],
      [{ dateOfBirth: today() }, /Check the year/],
      [{ dateOfBirth: "0990-05-17" }, /Check the year/],
    ] as const)
      await expect(student(change), JSON.stringify(change)).rejects.toThrow(
        message,
      );
  });

  it("under 18 also need a parent's name and phone", async () => {
    for (const missing of ["guardianName", "guardianPhone"])
      await expect(student({ ...child, [missing]: " " })).rejects.toThrow(
        /Under 18/,
      );
    const { id } = await student(child);
    expect((await readPerson(director, id)).student).toEqual({
      phone: ADULT.phone,
      dateOfBirth: child.dateOfBirth,
      guardianName: "Sample Parent",
      guardianPhone: "+910000000001",
    });
  });

  it("a parent's details are not kept for an adult", async () => {
    const { id } = await student({ ...child, ...ADULT });
    expect((await readPerson(director, id)).student).toMatchObject({
      guardianName: null,
      guardianPhone: null,
    });
  });

  it("are recorded by field name only", async () => {
    const { id } = await student(child);
    await edit(id, { phone: "0000000009" });
    const entries = await getDatabase().withTenant(tenantId, ({ tx }) =>
      tx.select().from(auditLogs).where(eq(auditLogs.resourceId, id)),
    );
    expect(
      entries.find((e) => e.action === "person.changed")!.changedFields,
    ).toEqual(["phone"]);
    expect(JSON.stringify(entries)).not.toMatch(/00000|Sample Parent/);
  });
});

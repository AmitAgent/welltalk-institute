import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, it } from "vitest";
import { getDatabase } from "@/db";
import { today } from "@/lib/today";
import type { Access } from "@/modules/access";
import {
  checkImport,
  createPerson,
  importStudents,
  listPeople,
  readPerson,
} from "@/modules/people";
import { newEmail } from "./logins";
import { addMember, auditedActions, createInstitute } from "./world";

const HEAD = "Name,Email,Phone,Date of birth,Parent name,Parent phone";
const child = `31/01/${Number(today().slice(0, 4)) - 15}`;
let director: Access;

const row = (change: Partial<Record<string, string>> = {}) => {
  const cells = {
    name: `Student ${randomUUID()}`,
    email: newEmail(),
    phone: "0000000000",
    born: "17/05/1990",
    parent: "",
    parentPhone: "",
    ...change,
  };
  return Object.values(cells).join(",");
};
const list = (...rows: string[]) => [HEAD, ...rows].join("\n");
const total = async () => (await listPeople(director)).length;

beforeAll(async () => {
  const { tenantId } = await createInstitute();
  director = await addMember(tenantId, ["director"]);
});
afterAll(() => getDatabase().close());

it("a preview saves nothing; confirming saves everyone, without inviting them", async () => {
  const email = newEmail();
  const text = list(
    row({ name: '"Last, First"', email: email.toUpperCase() }),
    row({ born: "" }),
    row({ born: child, parent: "Sample Parent", parentPhone: "0000000001" }),
  );
  const before = await total();
  const check = await checkImport(director, text);
  expect(check.ready).toBe(true);
  expect(check.rows.map((r) => r.notes)).toEqual([
    [],
    [expect.stringMatching(/No date of birth/)],
    [expect.stringMatching(/Under 18/)],
  ]);
  expect(await total()).toBe(before);

  expect(await importStudents(director, text)).toEqual({ saved: 3 });
  expect(await total()).toBe(before + 3);
  const person = (await listPeople(director)).find((p) => p.email === email)!;
  expect(await readPerson(director, person.id)).toMatchObject({
    name: "Last, First",
    status: "no_login",
    roles: ["student"],
    student: { dateOfBirth: "1990-05-17", phone: "0000000000" },
  });
  expect(await auditedActions(director.tenantId, person.id)).toEqual([
    "person.imported",
  ]);
});

it("names the problem of each row, and one bad row stops all", async () => {
  const existing = await createPerson(director, {
    name: "Known",
    email: newEmail(),
    roles: ["teacher"],
  });
  const known = (await readPerson(director, existing.id)).email!;
  const twice = newEmail();
  const text = list(
    row(),
    row({ name: "" }),
    row({ email: "nonsense" }),
    row({ phone: "" }),
    row({ born: "31/02/2010" }),
    row({ born: child }),
    row({ email: known }),
    row({ email: twice }),
    row({ email: twice.toUpperCase() }),
    `${row()},,extra`,
  );
  const before = await total();
  const check = await checkImport(director, text);
  expect(check.ready).toBe(false);
  expect(check.rows.map((r) => r.errors)).toEqual([
    [],
    ["Name: Enter the person's name."],
    ["Email: Enter an email address, such as name@example.com."],
    ["Phone: Enter the student's phone number."],
    ["Date of birth: Enter a real date."],
    [
      "Parent name: Under 18: enter a parent's name.",
      "Parent phone: Under 18: enter a parent's phone.",
    ],
    ["Duplicate: this email is already in People."],
    [],
    ["Duplicate: same email as line 9."],
    ["This line has more cells than there are headings."],
  ]);
  // Confirming anyway, as a changed request could.
  expect(await importStudents(director, text)).toMatchObject({ ready: false });
  expect(await total()).toBe(before);
});

it("shows the same name and phone as a possible duplicate, without refusing it", async () => {
  const twin = { name: `Twin ${randomUUID()}` };
  await importStudents(director, list(row(twin)));
  const check = await checkImport(
    director,
    list(row({ name: twin.name.toUpperCase() }), row(twin)),
  );
  expect(check.ready).toBe(true);
  expect(check.rows[0]!.notes).toEqual([
    "Someone in People has the same name and phone.",
  ]);
  expect(check.rows[1]!.notes).toContain("Same name and phone as line 2.");
});

it("two people importing the same list at once save it once", async () => {
  const text = list(row(), row());
  const before = await total();
  const results = await Promise.allSettled([
    importStudents(director, text),
    importStudents(director, text),
  ]);
  const saved = results.filter(
    (r) => r.status === "fulfilled" && "saved" in r.value,
  );
  expect(saved).toHaveLength(1);
  expect(await total()).toBe(before + 2);
});

it.each([
  ["", /Paste the list/],
  [HEAD, /no students/],
  ["Name,Phone\nA,1", /Missing: Email/],
  ["Student A,a@example.com,0000000000", /do not know/],
  [`${HEAD},Fees\n${row()},1`, /do not know: "Fees"/],
  [`${HEAD},Email\n${row()},1`, /there twice/],
  [`${HEAD}\nCaf\uFFFD`, /could not be read/],
  [list(...Array.from({ length: 501 }, () => row())), /at most 500/],
])("refuses a list it cannot read (%#)", async (text, message) => {
  await expect(checkImport(director, text)).rejects.toThrow(message);
});

it("takes 500 students in one go", async () => {
  const text = list(...Array.from({ length: 500 }, () => row()));
  expect(await importStudents(director, text)).toEqual({ saved: 500 });
});

it("is refused to a teacher and a student", async () => {
  for (const role of ["teacher", "student"] as const) {
    const who = await addMember(director.tenantId, [role]);
    await expect(checkImport(who, list(row()))).rejects.toThrow("forbidden");
    await expect(importStudents(who, list(row()))).rejects.toThrow("forbidden");
  }
});

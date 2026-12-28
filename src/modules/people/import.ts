import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { getDatabase, type TenantScope } from "@/db";
import { membershipRoles, memberships, studentProfiles } from "@/db/schema";
import { isUnder18, type Day } from "@/lib/dates";
import { InputError } from "@/lib/input-error";
import { today } from "@/lib/today";
import { requirePermission, type Access } from "@/modules/access";
import { changedDetails, personSchema, type StudentDetails } from "./details";
import { EMAIL_USED, isDuplicate, record } from "./records";
import { readTable } from "./table";

export const IMPORT_MAX_ROWS = 500;
const MAX_CHARACTERS = 200_000;

/** Heading in the list, other headings people use, and the field it fills. */
const COLUMNS = [
  ["Name", ["full name", "student name", "student"], "name"],
  ["Email", ["e-mail", "email address"], "email"],
  ["Phone", ["mobile", "phone number", "mobile number"], "phone"],
  ["Date of birth", ["dob", "birth date"], "dateOfBirth"],
  ["Parent name", ["parent's name", "guardian name"], "guardianName"],
  ["Parent phone", ["parent's phone", "guardian phone"], "guardianPhone"],
] as const;
type Field = (typeof COLUMNS)[number][2];
const REQUIRED: Field[] = ["name", "email", "phone"];

const LABELS = Object.fromEntries(
  COLUMNS.map(([label, , field]) => [field, label]),
) as Record<Field, string>;

export type ImportRow = {
  /** The line in the pasted text or file, counted from 1 with the headings. */
  line: number;
  name: string;
  email: string;
  phone: string;
  dateOfBirth: Day | null;
  under18: boolean;
  /** Each stops the whole import. */
  errors: string[];
  /** Worth a look, but the person may go on. */
  notes: string[];
};
export type ImportCheck = { rows: ImportRow[]; ready: boolean };

type Ready = {
  name: string;
  email: string;
  student: StudentDetails;
};

/** "2010-03-05" and "05/03/2010" are read. The second is day first, and the preview writes the month as a word. */
export function readDate(text: string): string {
  const match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  if (!match) return text;
  const [, day, month, year] = match;
  return `${year}-${month!.padStart(2, "0")}-${day!.padStart(2, "0")}`;
}

function readRows(text: string) {
  if (text.length > MAX_CHARACTERS)
    throw new InputError("text", "This list is too long. Import it in parts.");
  if (text.includes("\uFFFD") || text.includes("\0"))
    throw new InputError(
      "text",
      "Some letters could not be read. Save the file as CSV UTF-8, or copy the cells and paste them here.",
    );
  const [head, ...body] = readTable(text);
  if (!head) throw new InputError("text", "Paste the list or choose a file.");
  const seen = new Set<Field>();
  const fields = head.cells.map((cell) => {
    const heading = cell.toLowerCase().replace(/\s+/g, " ");
    if (!heading) return null;
    const column = COLUMNS.find(
      ([label, others]) =>
        label.toLowerCase() === heading ||
        (others as readonly string[]).includes(heading),
    );
    // A column that would be dropped silently could be one the Director counts on.
    if (!column)
      throw new InputError(
        "text",
        `The first line has a heading we do not know: "${cell.slice(0, 40)}". Use ${COLUMNS.map(([label]) => label).join(", ")}.`,
      );
    if (seen.has(column[2]))
      throw new InputError("text", `The heading ${column[0]} is there twice.`);
    seen.add(column[2]);
    return column[2];
  });
  const missing = REQUIRED.filter((field) => !seen.has(field));
  if (missing.length > 0)
    throw new InputError(
      "text",
      `The first line must hold the headings. Missing: ${missing.map((f) => LABELS[f]).join(", ")}.`,
    );
  if (body.length === 0)
    throw new InputError("text", "There are headings but no students.");
  if (body.length > IMPORT_MAX_ROWS)
    throw new InputError(
      "text",
      `This list has ${body.length} students. Import at most ${IMPORT_MAX_ROWS} at a time.`,
    );
  return body.map(({ line, cells }) => {
    const values = Object.fromEntries(
      COLUMNS.map(([, , field]) => [field, cells[fields.indexOf(field)] ?? ""]),
    ) as Record<Field, string>;
    const extra = cells.slice(fields.length).some((cell) => cell !== "");
    return { line, values, extra };
  });
}

const sameName = (text: string) => text.toLowerCase().replace(/\s+/g, " ");

async function check({ tenantId, tx }: TenantScope, text: string) {
  const day = today();
  const schema = personSchema(day);
  const people = await tx
    .select({
      name: memberships.name,
      email: memberships.email,
      phone: studentProfiles.phone,
    })
    .from(memberships)
    .leftJoin(
      studentProfiles,
      and(
        eq(studentProfiles.tenantId, memberships.tenantId),
        eq(studentProfiles.membershipId, memberships.id),
      ),
    )
    .where(eq(memberships.tenantId, tenantId));
  const usedEmails = new Set(people.map((person) => person.email));
  const known = new Set(
    people.map((person) => `${sameName(person.name)} ${person.phone}`),
  );

  const emailLines = new Map<string, number>();
  const personLines = new Map<string, number>();
  const ready: Ready[] = [];
  const rows = readRows(text).map(({ line, values, extra }): ImportRow => {
    const errors: string[] = [];
    const notes: string[] = [];
    const parsed = schema.safeParse({
      ...values,
      dateOfBirth: readDate(values.dateOfBirth),
      roles: ["student"],
    });
    if (extra) errors.push("This line has more cells than there are headings.");
    if (!parsed.success)
      for (const issue of parsed.error.issues)
        errors.push(`${LABELS[issue.path[0] as Field]}: ${issue.message}`);

    const email = parsed.data?.email ?? values.email.toLowerCase();
    const phone = parsed.data?.student?.phone ?? values.phone;
    const dateOfBirth = parsed.data?.student?.dateOfBirth ?? null;
    if (email) {
      const other = emailLines.get(email);
      if (other) errors.push(`Duplicate: same email as line ${other}.`);
      else emailLines.set(email, line);
      if (usedEmails.has(email))
        errors.push("Duplicate: this email is already in People.");
    }
    const same = `${sameName(values.name)} ${phone}`;
    const twin = personLines.get(same);
    if (twin) notes.push(`Same name and phone as line ${twin}.`);
    else personLines.set(same, line);
    if (known.has(same))
      notes.push("Someone in People has the same name and phone.");

    const under18 = !!dateOfBirth && isUnder18(dateOfBirth, day);
    if (parsed.success) {
      if (!dateOfBirth)
        notes.push("No date of birth: cannot be invited until it is added.");
      if (under18)
        notes.push("Under 18: cannot be invited until consent is recorded.");
      ready.push({
        name: parsed.data.name,
        email,
        student: parsed.data.student!,
      });
    }
    return {
      line,
      name: values.name,
      email,
      phone,
      dateOfBirth,
      under18,
      errors,
      notes,
    };
  });
  return {
    rows,
    ready: rows.every((row) => row.errors.length === 0),
    people: ready,
  };
}

/** Saves nothing. */
export async function checkImport(
  access: Access,
  text: string,
): Promise<ImportCheck> {
  requirePermission(access, "people.import");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const { rows, ready } = await check(scope, text);
    return { rows, ready };
  });
}

/**
 * Checks the same text again, because People may have changed since the preview, then saves every student or none.
 * No invitation is made: links are shared by hand, one by one.
 */
export async function importStudents(
  access: Access,
  text: string,
): Promise<{ saved: number } | ImportCheck> {
  requirePermission(access, "people.import");
  try {
    return await getDatabase().withTenant(access.tenantId, async (scope) => {
      const { tenantId, tx } = scope;
      const { rows, ready, people } = await check(scope, text);
      if (!ready) return { rows, ready };
      const added = people.map((person) => ({ ...person, id: randomUUID() }));
      await tx
        .insert(memberships)
        .values(
          added.map(({ id, name, email }) => ({ id, tenantId, name, email })),
        );
      await tx.insert(membershipRoles).values(
        added.map(({ id }) => ({
          tenantId,
          membershipId: id,
          role: "student" as const,
        })),
      );
      await tx.insert(studentProfiles).values(
        added.map(({ id, student }) => ({
          ...student,
          tenantId,
          membershipId: id,
        })),
      );
      // One shared number ties the entries of one import together.
      const requestId = randomUUID();
      for (const { id, student } of added)
        await record(
          scope,
          access,
          "person.imported",
          id,
          ["name", "email", "roles", ...changedDetails(null, student)],
          requestId,
        );
      return { saved: added.length };
    });
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    // Someone added one of these people at this very moment. Nothing was saved.
    throw new InputError("text", `${EMAIL_USED.message} Check the list again.`);
  }
}

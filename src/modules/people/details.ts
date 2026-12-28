import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { TenantScope } from "@/db";
import { studentProfiles } from "@/db/schema";
import { isUnder18, type Day } from "@/lib/dates";
import { personFields } from "./records";

export type StudentDetails = {
  phone: string;
  dateOfBirth: Day | null;
  guardianName: string | null;
  guardianPhone: string | null;
};

const PHONE = /^\+?\d{10,15}$/;
/** Spaces, dots, dashes and brackets are only for reading. Nothing is guessed, such as a country code. */
export const cleanPhone = (text: string) => text.replace(/[\s().-]/g, "");

/** A form sends every field; other callers may leave the student fields out. */
const inputSchema = z.object({
  ...personFields,
  phone: z.string().default(""),
  dateOfBirth: z.string().trim().default(""),
  guardianName: z
    .string()
    .trim()
    .max(120, "Use at most 120 characters.")
    .default(""),
  guardianPhone: z.string().default(""),
});
export type PersonInput = Omit<z.input<typeof inputSchema>, "roles"> & {
  roles: string[];
};

/**
 * Checks one person, from a form or an imported row. The student fields count only for a student, and the parent's
 * only under 18; what does not count is not kept.
 */
export const personSchema = (today: Day) =>
  inputSchema.transform((input, context) => {
    const { name, email, roles } = input;
    if (!roles.includes("student"))
      return { name, email, roles, student: null };
    const refuse = (field: string, message: string) =>
      context.addIssue({ code: "custom", path: [field], message });

    const phone = cleanPhone(input.phone);
    if (!phone) refuse("phone", "Enter the student's phone number.");
    else if (!PHONE.test(phone))
      refuse("phone", "Enter a phone number of 10 to 15 digits.");

    const dateOfBirth = input.dateOfBirth || null;
    let under18 = false;
    if (dateOfBirth) {
      if (!z.iso.date().safeParse(dateOfBirth).success)
        refuse("dateOfBirth", "Enter a real date.");
      else if (dateOfBirth >= today || dateOfBirth < "1900-01-01")
        refuse("dateOfBirth", "Check the year of this date.");
      else under18 = isUnder18(dateOfBirth, today);
    }
    const guardianPhone = cleanPhone(input.guardianPhone);
    if (under18) {
      if (!input.guardianName)
        refuse("guardianName", "Under 18: enter a parent's name.");
      if (!guardianPhone)
        refuse("guardianPhone", "Under 18: enter a parent's phone.");
      else if (!PHONE.test(guardianPhone))
        refuse("guardianPhone", "Enter a phone number of 10 to 15 digits.");
    }
    const student: StudentDetails = {
      phone,
      dateOfBirth,
      guardianName: under18 ? input.guardianName : null,
      guardianPhone: under18 ? guardianPhone : null,
    };
    return { name, email, roles, student };
  });

export const DETAIL_FIELDS = {
  phone: "phone",
  dateOfBirth: "date_of_birth",
  guardianName: "guardian_name",
  guardianPhone: "guardian_phone",
} as const satisfies Record<keyof StudentDetails, string>;

/** Names of the fields that differ, for the audit log. */
export const changedDetails = (
  before: StudentDetails | null,
  after: StudentDetails,
) =>
  (Object.keys(DETAIL_FIELDS) as (keyof StudentDetails)[])
    .filter((field) => (before?.[field] ?? null) !== after[field])
    .map((field) => DETAIL_FIELDS[field]);

export async function loadDetails(
  { tenantId, tx }: TenantScope,
  id: string,
): Promise<StudentDetails | null> {
  const [row] = await tx
    .select({
      phone: studentProfiles.phone,
      dateOfBirth: studentProfiles.dateOfBirth,
      guardianName: studentProfiles.guardianName,
      guardianPhone: studentProfiles.guardianPhone,
    })
    .from(studentProfiles)
    .where(
      and(
        eq(studentProfiles.tenantId, tenantId),
        eq(studentProfiles.membershipId, id),
      ),
    );
  return row ?? null;
}

export const saveDetails = (
  { tenantId, tx }: TenantScope,
  id: string,
  details: StudentDetails,
) =>
  tx
    .insert(studentProfiles)
    .values({ ...details, tenantId, membershipId: id })
    .onConflictDoUpdate({
      target: [studentProfiles.tenantId, studentProfiles.membershipId],
      set: { ...details, updatedAt: new Date() },
    });

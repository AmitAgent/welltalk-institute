/** The fields of the person form. Apart from the form itself, because the server uses them too. */
export const PERSON_TEXT_FIELDS = [
  "name",
  "email",
  "phone",
  "dateOfBirth",
  "guardianName",
  "guardianPhone",
] as const;

export type PersonValues = Record<
  (typeof PERSON_TEXT_FIELDS)[number],
  string
> & { roles: string[] };

export const NO_VALUES: PersonValues = {
  name: "",
  email: "",
  phone: "",
  dateOfBirth: "",
  guardianName: "",
  guardianPhone: "",
  roles: [],
};

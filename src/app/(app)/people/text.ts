import type { Person } from "@/modules/people";

/** Written out here so the pages need nothing from the database layer. */
export const ROLE_TEXT = {
  director: "Director",
  teacher: "Teacher",
  student: "Student",
};

export const rolesText = (roles: (keyof typeof ROLE_TEXT)[]) =>
  roles.map((role) => ROLE_TEXT[role]).join(", ");

const STATUS_TEXT = {
  active: "Can sign in",
  invited: "Invited, not accepted yet",
  invitation_expired: "Invitation expired",
  no_login: "Not invited yet",
  removed: "Access removed",
};
export const NEED_TEXT = {
  birth_date: "Needs date of birth",
  consent: "Needs a parent's consent",
};

/** What stops them comes first: a login is no use while something is missing. */
export const statusText = ({ status, needs }: Person) =>
  status !== "removed" && needs ? NEED_TEXT[needs] : STATUS_TEXT[status];

export const RELATIONSHIP_TEXT = {
  mother: "Mother",
  father: "Father",
  legal_guardian: "Legal guardian",
};
export const METHOD_TEXT = {
  signed_form: "Signed form",
  in_person: "In person",
  phone_call: "Phone call",
  written_message: "Written message",
};

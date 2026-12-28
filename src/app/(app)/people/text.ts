/** Written out here so the pages need nothing from the database layer. */
export const ROLE_TEXT = {
  director: "Director",
  teacher: "Teacher",
  student: "Student",
};

export const rolesText = (roles: (keyof typeof ROLE_TEXT)[]) =>
  roles.map((role) => ROLE_TEXT[role]).join(", ");

export const STATUS_TEXT = {
  active: "Can sign in",
  invited: "Invited, not accepted yet",
  invitation_expired: "Invitation expired",
  no_login: "No login",
  removed: "Access removed",
};

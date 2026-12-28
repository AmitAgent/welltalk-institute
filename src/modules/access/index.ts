import type { Role } from "@/db/schema";

/** What each role may do. Services check these keys before they touch the database. */
const ROLE_PERMISSIONS = {
  director: [
    "home.director",
    "people.read",
    "people.create",
    "people.edit",
    "people.import",
    "people.invite",
    "people.reset_password",
    "people.change_access",
    "activity.read",
    "consents.read",
    "consents.manage",
    "batches.read",
    "batches.manage",
    "feedback.progress",
    "growth.counts",
    "announcements.read",
    "announcements.write",
    "announcements.write_everyone",
  ],
  teacher: [
    "home.teacher",
    "batches.read_assigned",
    "activities.manage",
    "resources.manage",
    "quizzes.manage",
    "practice.manage",
    "growth.read_assigned",
    "announcements.read",
    "announcements.write",
  ],
  student: [
    "home.student",
    "batches.read_enrolled",
    "feedback.read_own",
    "resources.read_published",
    "quizzes.take",
    "practice.do",
    "growth.read_own",
    "announcements.read",
  ],
} as const satisfies Record<Role, readonly string[]>;

export type Permission = (typeof ROLE_PERMISSIONS)[Role][number];

/** Who is asking. Built on the server from the session and the membership, never from the request's content. */
export type Access = {
  tenantId: string;
  userId: string;
  membershipId: string;
  name: string;
  email: string;
  roles: Role[];
  permissions: ReadonlySet<Permission>;
  /** A Director who has not set up two-factor: signed in, but with no permissions at all. */
  needsTwoFactor: boolean;
  /** True for anyone who has it on, also someone who is no longer a Director. */
  hasTwoFactor: boolean;
};

export function buildAccess(
  person: Omit<Access, "permissions" | "needsTwoFactor" | "hasTwoFactor"> & {
    twoFactorEnabled: boolean;
  },
): Access {
  const { twoFactorEnabled, ...rest } = person;
  const needsTwoFactor = rest.roles.includes("director") && !twoFactorEnabled;
  return {
    ...rest,
    needsTwoFactor,
    hasTwoFactor: twoFactorEnabled,
    permissions: new Set(
      needsTwoFactor ? [] : rest.roles.flatMap((r) => ROLE_PERMISSIONS[r]),
    ),
  };
}

export class AccessError extends Error {
  constructor(readonly reason: "forbidden" | "not_found") {
    super(reason);
    this.name = "AccessError";
  }
}

export const can = (access: Access, permission: Permission) =>
  access.permissions.has(permission);

export function requirePermission(access: Access, permission: Permission) {
  if (!can(access, permission)) throw new AccessError("forbidden");
}

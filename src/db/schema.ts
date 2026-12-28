import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  pgPolicy,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Rules for every table that belongs to an institute:
 * - it has `tenant_id` and the `tenant_isolation` policy
 * - a foreign key to another such table includes `tenant_id`
 * - its migration also adds FORCE ROW LEVEL SECURITY and the grants for welltalk_app
 * `tests/db/isolation.test.ts` checks the first three on whatever tables exist.
 */

// No scope gives NULL, and NULL matches no row.
const scopedTenantId = sql`nullif(current_setting('app.tenant_id', true), '')::uuid`;

const tenantIsolation = () =>
  pgPolicy("tenant_isolation", {
    using: sql`tenant_id = ${scopedTenantId}`,
    withCheck: sql`tenant_id = ${scopedTenantId}`,
  });

const id = () => uuid("id").primaryKey().defaultRandom();
const moment = (name: string) => timestamp(name, { withTimezone: true });
const createdAt = () => moment("created_at").notNull().defaultNow();
const updatedAt = () =>
  moment("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

export const tenants = pgTable(
  "tenants",
  {
    id: id(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  () => [
    pgPolicy("tenant_isolation", {
      using: sql`id = ${scopedTenantId}`,
      withCheck: sql`id = ${scopedTenantId}`,
    }),
  ],
);

/** A login. Belongs to no institute, so it has no policy; the app role has no access to it yet (Part C). */
export const users = pgTable("users", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** A person in one institute. Never deleted: `ended_at` closes it, so history keeps its author. */
export const memberships = pgTable(
  "memberships",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    endedAt: moment("ended_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("memberships_tenant_id_id_key").on(t.tenantId, t.id),
    unique("memberships_tenant_id_user_id_key").on(t.tenantId, t.userId),
    index("memberships_user_id_idx").on(t.userId),
    tenantIsolation(),
  ],
);

export const ROLES = ["director", "teacher", "student"] as const;
export type Role = (typeof ROLES)[number];

/** One row per role, so one person can hold several. */
export const membershipRoles = pgTable(
  "membership_roles",
  {
    tenantId: uuid("tenant_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    role: text("role", { enum: ROLES }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.membershipId, t.role] }),
    foreignKey({
      name: "membership_roles_membership_fk",
      columns: [t.tenantId, t.membershipId],
      foreignColumns: [memberships.tenantId, memberships.id],
    }),
    check(
      "membership_roles_role_check",
      sql`${t.role} in ('director', 'teacher', 'student')`,
    ),
    tenantIsolation(),
  ],
);

/** Append-only: grants and triggers in the migration refuse change and removal. */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    /** Empty when a script or scheduled job made the change. */
    actorMembershipId: uuid("actor_membership_id"),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: uuid("resource_id").notNull(),
    /** Names of the changed fields, never their values. */
    changedFields: text("changed_fields")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    requestId: uuid("request_id"),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: "audit_logs_actor_fk",
      columns: [t.tenantId, t.actorMembershipId],
      foreignColumns: [memberships.tenantId, memberships.id],
    }),
    index("audit_logs_tenant_id_created_at_idx").on(t.tenantId, t.createdAt),
    index("audit_logs_resource_idx").on(
      t.tenantId,
      t.resourceType,
      t.resourceId,
    ),
    tenantIsolation(),
  ],
);

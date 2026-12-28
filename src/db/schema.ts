import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  pgPolicy,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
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

/*
 * Logins. These tables follow Better Auth's schema and belong to no institute, so they have no policy. Being able to
 * sign in gives nothing by itself: every request also needs an active membership (src/modules/access).
 */
export const users = pgTable("users", {
  id: id(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

const userId = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: userId(),
    token: text("token").notNull().unique(),
    expiresAt: moment("expires_at").notNull(),
    /** Required by the library, always left empty: we do not keep where people sign in from. */
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

/** One way for a person to sign in. Today only "credential" (password); phone sign-in would add to this. */
export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    userId: userId(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    password: text("password"),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: moment("access_token_expires_at"),
    refreshTokenExpiresAt: moment("refresh_token_expires_at"),
    scope: text("scope"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("accounts_provider_id_account_id_key").on(t.providerId, t.accountId),
    index("accounts_user_id_idx").on(t.userId),
  ],
);

export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: moment("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("verifications_identifier_idx").on(t.identifier)],
);

export const twoFactors = pgTable("two_factors", {
  id: id(),
  userId: userId().unique(),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  verified: boolean("verified").notNull().default(true),
  failedVerificationCount: integer("failed_verification_count")
    .notNull()
    .default(0),
  lockedUntil: moment("locked_until"),
});

/** `key` is a keyed hash, so the table never holds an email or an address. */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").primaryKey(),
    count: integer("count").notNull(),
    windowStartedAt: moment("window_started_at").notNull().defaultNow(),
  },
  (t) => [index("rate_limits_window_started_at_idx").on(t.windowStartedAt)],
);

/**
 * A person in one institute. `userId` is empty until they accept an invitation, so someone without an email can have a
 * record and no login. Never deleted: `ended_at` closes it, so history keeps its author.
 */
export const memberships = pgTable(
  "memberships",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    userId: uuid("user_id").references(() => users.id),
    name: text("name").notNull(),
    /** The address they will sign in with. Always lower case. */
    email: text("email"),
    endedAt: moment("ended_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("memberships_tenant_id_id_key").on(t.tenantId, t.id),
    unique("memberships_tenant_id_user_id_key").on(t.tenantId, t.userId),
    unique("memberships_tenant_id_email_key").on(t.tenantId, t.email),
    index("memberships_user_id_idx").on(t.userId),
    check("memberships_email_check", sql`${t.email} = lower(${t.email})`),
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

/** Links the Director shares by hand. The token itself is never stored, only its hash. */
export const accessLinks = pgTable(
  "access_links",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    purpose: text("purpose", {
      enum: ["invitation", "password_reset"],
    }).notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    /** Empty when a script on the server made the link. */
    createdByMembershipId: uuid("created_by_membership_id"),
    expiresAt: moment("expires_at").notNull(),
    usedAt: moment("used_at"),
    /** Set when a newer link replaces this one, or the person's access ends. */
    revokedAt: moment("revoked_at"),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: "access_links_membership_fk",
      columns: [t.tenantId, t.membershipId],
      foreignColumns: [memberships.tenantId, memberships.id],
    }),
    foreignKey({
      name: "access_links_created_by_fk",
      columns: [t.tenantId, t.createdByMembershipId],
      foreignColumns: [memberships.tenantId, memberships.id],
    }),
    // One open link of each kind per person.
    uniqueIndex("access_links_open_key")
      .on(t.tenantId, t.membershipId, t.purpose)
      .where(sql`used_at is null and revoked_at is null`),
    check(
      "access_links_purpose_check",
      sql`${t.purpose} in ('invitation', 'password_reset')`,
    ),
    tenantIsolation(),
  ],
);

export const courses = pgTable(
  "courses",
  {
    id: id(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id),
    name: text("name").notNull(),
    archivedAt: moment("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("courses_tenant_id_id_key").on(t.tenantId, t.id),
    tenantIsolation(),
  ],
);

export const batches = pgTable(
  "batches",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    courseId: uuid("course_id").notNull(),
    name: text("name").notNull(),
    startsOn: date("starts_on"),
    /** The last day, for people to read. It gives or ends nobody's access. */
    endsOn: date("ends_on"),
    archivedAt: moment("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("batches_tenant_id_id_key").on(t.tenantId, t.id),
    foreignKey({
      name: "batches_course_fk",
      columns: [t.tenantId, t.courseId],
      foreignColumns: [courses.tenantId, courses.id],
    }),
    index("batches_course_idx").on(t.tenantId, t.courseId),
    check("batches_dates_check", sql`${t.endsOn} >= ${t.startsOn}`),
    tenantIsolation(),
  ],
);

/**
 * Someone's time in a batch. `ends_before` is the first day it no longer holds, so ending it today works at once and a
 * move leaves neither a gap nor an overlap. Rows are closed, never deleted: together they are the history.
 */
const placeColumns = () => ({
  id: id(),
  tenantId: uuid("tenant_id").notNull(),
  batchId: uuid("batch_id").notNull(),
  membershipId: uuid("membership_id").notNull(),
  startsOn: date("starts_on").notNull(),
  endsBefore: date("ends_before"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const teacherAssignments = pgTable(
  "teacher_assignments",
  placeColumns(),
  (t) => [
    foreignKey({
      name: "teacher_assignments_batch_fk",
      columns: [t.tenantId, t.batchId],
      foreignColumns: [batches.tenantId, batches.id],
    }),
    foreignKey({
      name: "teacher_assignments_membership_fk",
      columns: [t.tenantId, t.membershipId],
      foreignColumns: [memberships.tenantId, memberships.id],
    }),
    uniqueIndex("teacher_assignments_open_key")
      .on(t.tenantId, t.batchId, t.membershipId)
      .where(sql`ends_before is null`),
    index("teacher_assignments_person_idx").on(t.tenantId, t.membershipId),
    check(
      "teacher_assignments_dates_check",
      sql`${t.endsBefore} >= ${t.startsOn}`,
    ),
    tenantIsolation(),
  ],
);

export const batchEnrollments = pgTable(
  "batch_enrollments",
  {
    ...placeColumns(),
    /** The place this one replaced, when the student was moved. */
    movedFromId: uuid("moved_from_id"),
  },
  (t) => [
    unique("batch_enrollments_tenant_id_id_key").on(t.tenantId, t.id),
    foreignKey({
      name: "batch_enrollments_batch_fk",
      columns: [t.tenantId, t.batchId],
      foreignColumns: [batches.tenantId, batches.id],
    }),
    foreignKey({
      name: "batch_enrollments_membership_fk",
      columns: [t.tenantId, t.membershipId],
      foreignColumns: [memberships.tenantId, memberships.id],
    }),
    foreignKey({
      name: "batch_enrollments_moved_from_fk",
      columns: [t.tenantId, t.movedFromId],
      foreignColumns: [t.tenantId, t.id],
    }),
    uniqueIndex("batch_enrollments_open_key")
      .on(t.tenantId, t.batchId, t.membershipId)
      .where(sql`ends_before is null`),
    index("batch_enrollments_person_idx").on(t.tenantId, t.membershipId),
    check(
      "batch_enrollments_dates_check",
      sql`${t.endsBefore} >= ${t.startsOn}`,
    ),
    tenantIsolation(),
  ],
);

/**
 * What is known about a student beyond name and email. A student from before this table has no row, which counts as no
 * date of birth. Only a Director reads it.
 */
export const studentProfiles = pgTable(
  "student_profiles",
  {
    tenantId: uuid("tenant_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    /** For contact only, never for signing in (decision D2). Digits, with or without a leading "+". */
    phone: text("phone").notNull(),
    dateOfBirth: date("date_of_birth"),
    /** Kept only while the student is under 18. */
    guardianName: text("guardian_name"),
    guardianPhone: text("guardian_phone"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.membershipId] }),
    foreignKey({
      name: "student_profiles_membership_fk",
      columns: [t.tenantId, t.membershipId],
      foreignColumns: [memberships.tenantId, memberships.id],
    }),
    check(
      "student_profiles_guardian_check",
      sql`(${t.guardianName} is null) = (${t.guardianPhone} is null)`,
    ),
    tenantIsolation(),
  ],
);

export const CONSENT_RELATIONSHIPS = [
  "mother",
  "father",
  "legal_guardian",
] as const;
export const CONSENT_METHODS = [
  "signed_form",
  "in_person",
  "phone_call",
  "written_message",
] as const;

/**
 * A parent's consent for a student under 18. Each row is one event, given or withdrawn, and the newest one counts.
 * Append-only: grants and triggers in the migration refuse change and removal.
 */
export const guardianConsents = pgTable(
  "guardian_consents",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    /** 1, 2, 3 for each student. */
    sequence: integer("sequence").notNull(),
    event: text("event", { enum: ["given", "withdrawn"] }).notNull(),
    /** As it was that day. The student's own record may change later. */
    guardianName: text("guardian_name").notNull(),
    relationship: text("relationship", {
      enum: CONSENT_RELATIONSHIPS,
    }).notNull(),
    method: text("method", { enum: CONSENT_METHODS }).notNull(),
    happenedOn: date("happened_on").notNull(),
    /** Names a text in src/modules/people/consent-wording.ts. */
    wordingVersion: text("wording_version").notNull(),
    recordedByMembershipId: uuid("recorded_by_membership_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("guardian_consents_sequence_key").on(
      t.tenantId,
      t.membershipId,
      t.sequence,
    ),
    foreignKey({
      name: "guardian_consents_membership_fk",
      columns: [t.tenantId, t.membershipId],
      foreignColumns: [memberships.tenantId, memberships.id],
    }),
    foreignKey({
      name: "guardian_consents_recorded_by_fk",
      columns: [t.tenantId, t.recordedByMembershipId],
      foreignColumns: [memberships.tenantId, memberships.id],
    }),
    check(
      "guardian_consents_event_check",
      sql`${t.event} in ('given', 'withdrawn')`,
    ),
    tenantIsolation(),
  ],
);

export const ACTIVITY_MODES = ["individual", "group"] as const;
export const ACTIVITY_STATUSES = [
  "draft",
  "ready",
  "in_progress",
  "completed",
] as const;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];

/** A speaking activity of one batch. Deleted only while it has no notes; after that it is archived. */
export const activities = pgTable(
  "activities",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    batchId: uuid("batch_id").notNull(),
    createdByMembershipId: uuid("created_by_membership_id").notNull(),
    title: text("title").notNull(),
    /** The teacher's own words. Suggestions are only suggestions. */
    type: text("type").notNull(),
    heldOn: date("held_on").notNull(),
    instructions: text("instructions"),
    mode: text("mode", { enum: ACTIVITY_MODES }).notNull(),
    /** Names only. A note keeps its own copy of the ones that were chosen. */
    criteria: text("criteria")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    /** Empty when this activity has no marks. */
    maxMark: integer("max_mark"),
    /** The teacher decides for each activity whether students see the mark beside shared feedback. */
    showMarks: boolean("show_marks").notNull().default(false),
    status: text("status", { enum: ACTIVITY_STATUSES })
      .notNull()
      .default("draft"),
    archivedAt: moment("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("activities_tenant_id_id_key").on(t.tenantId, t.id),
    foreignKey({
      name: "activities_batch_fk",
      columns: [t.tenantId, t.batchId],
      foreignColumns: [batches.tenantId, batches.id],
    }),
    foreignKey({
      name: "activities_created_by_fk",
      columns: [t.tenantId, t.createdByMembershipId],
      foreignColumns: [memberships.tenantId, memberships.id],
    }),
    index("activities_batch_idx").on(t.tenantId, t.batchId, t.heldOn),
    check("activities_mode_check", sql`${t.mode} in ('individual', 'group')`),
    check(
      "activities_status_check",
      sql`${t.status} in ('draft', 'ready', 'in_progress', 'completed')`,
    ),
    check("activities_max_mark_check", sql`${t.maxMark} between 1 and 100`),
    tenantIsolation(),
  ],
);

const activityFk = (
  name: string,
  t: { tenantId: AnyPgColumn; activityId: AnyPgColumn },
) =>
  foreignKey({
    name,
    columns: [t.tenantId, t.activityId],
    foreignColumns: [activities.tenantId, activities.id],
  });

export const activityGroups = pgTable(
  "activity_groups",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    activityId: uuid("activity_id").notNull(),
    name: text("name").notNull(),
    position: integer("position").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("activity_groups_activity_key").on(t.tenantId, t.id, t.activityId),
    activityFk("activity_groups_activity_fk", t),
    index("activity_groups_activity_idx").on(t.tenantId, t.activityId),
    tenantIsolation(),
  ],
);

/** The students of the batch on the activity's day. The row stays when the student leaves the batch. */
export const activityParticipants = pgTable(
  "activity_participants",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    activityId: uuid("activity_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    groupId: uuid("group_id"),
    presenter: boolean("presenter").notNull().default(false),
    /** Everyone else took part. */
    absent: boolean("absent").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("activity_participants_activity_key").on(
      t.tenantId,
      t.id,
      t.activityId,
    ),
    unique("activity_participants_person_key").on(
      t.tenantId,
      t.activityId,
      t.membershipId,
    ),
    activityFk("activity_participants_activity_fk", t),
    foreignKey({
      name: "activity_participants_membership_fk",
      columns: [t.tenantId, t.membershipId],
      foreignColumns: [memberships.tenantId, memberships.id],
    }),
    // The group must be one of the same activity.
    foreignKey({
      name: "activity_participants_group_fk",
      columns: [t.tenantId, t.groupId, t.activityId],
      foreignColumns: [
        activityGroups.tenantId,
        activityGroups.id,
        activityGroups.activityId,
      ],
    }),
    index("activity_participants_person_idx").on(t.tenantId, t.membershipId),
    tenantIsolation(),
  ],
);

const authorFk = (
  name: string,
  t: { tenantId: AnyPgColumn },
  column: AnyPgColumn,
) =>
  foreignKey({
    name,
    columns: [t.tenantId, column],
    foreignColumns: [memberships.tenantId, memberships.id],
  });

/**
 * What a teacher observed about one student or one group in one activity. The `draft_` columns hold a note that is
 * still being written. When the teacher saves it, it becomes version 1 in `evaluation_notes` and these are emptied.
 */
export const evaluations = pgTable(
  "evaluations",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    activityId: uuid("activity_id").notNull(),
    participantId: uuid("participant_id"),
    groupId: uuid("group_id"),
    /** Goes up with every change of the note, so a second device notices that it is behind. */
    revision: integer("revision").notNull().default(0),
    draftNote: text("draft_note"),
    draftTags: text("draft_tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    draftMark: integer("draft_mark"),
    draftSavedAt: moment("draft_saved_at"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("evaluations_tenant_id_id_key").on(t.tenantId, t.id),
    unique("evaluations_participant_key").on(t.tenantId, t.participantId),
    unique("evaluations_group_key").on(t.tenantId, t.groupId),
    activityFk("evaluations_activity_fk", t),
    foreignKey({
      name: "evaluations_participant_fk",
      columns: [t.tenantId, t.participantId, t.activityId],
      foreignColumns: [
        activityParticipants.tenantId,
        activityParticipants.id,
        activityParticipants.activityId,
      ],
    }),
    foreignKey({
      name: "evaluations_group_fk",
      columns: [t.tenantId, t.groupId, t.activityId],
      foreignColumns: [
        activityGroups.tenantId,
        activityGroups.id,
        activityGroups.activityId,
      ],
    }),
    index("evaluations_activity_idx").on(t.tenantId, t.activityId),
    // One student or one group. Never both, never neither.
    check(
      "evaluations_one_subject_check",
      sql`num_nonnulls(${t.participantId}, ${t.groupId}) = 1`,
    ),
    tenantIsolation(),
  ],
);

/** The teacher's own words and mark. Append-only: a correction is a new version with a reason. */
export const evaluationNotes = pgTable(
  "evaluation_notes",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    evaluationId: uuid("evaluation_id").notNull(),
    version: integer("version").notNull(),
    note: text("note").notNull(),
    tags: text("tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    mark: integer("mark"),
    /** As it was that day, so "7" keeps its meaning. */
    maxMark: integer("max_mark"),
    reason: text("reason"),
    writtenByMembershipId: uuid("written_by_membership_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("evaluation_notes_version_key").on(
      t.tenantId,
      t.evaluationId,
      t.version,
    ),
    unique("evaluation_notes_evaluation_key").on(
      t.tenantId,
      t.id,
      t.evaluationId,
    ),
    foreignKey({
      name: "evaluation_notes_evaluation_fk",
      columns: [t.tenantId, t.evaluationId],
      foreignColumns: [evaluations.tenantId, evaluations.id],
    }),
    authorFk("evaluation_notes_written_by_fk", t, t.writtenByMembershipId),
    check(
      "evaluation_notes_mark_check",
      sql`${t.mark} is null or (${t.maxMark} is not null and ${t.mark} between 0 and ${t.maxMark})`,
    ),
    check(
      "evaluation_notes_reason_check",
      sql`(${t.version} = 1) = (${t.reason} is null)`,
    ),
    check(
      "evaluation_notes_content_check",
      sql`${t.note} <> '' or ${t.mark} is not null or cardinality(${t.tags}) > 0`,
    ),
    tenantIsolation(),
  ],
);

export const FEEDBACK_STATUSES = [
  "draft",
  "approved",
  "rejected",
  "replaced",
] as const;

/** Wording for the student. The words of a version never change; only a draft can be decided on, once. */
export const feedbackVersions = pgTable(
  "feedback_versions",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    evaluationId: uuid("evaluation_id").notNull(),
    /** The note it was written from. */
    noteId: uuid("note_id").notNull(),
    version: integer("version").notNull(),
    source: text("source", { enum: ["teacher", "ai"] }).notNull(),
    /** True for an AI draft and for anything a teacher made from one. */
    aiHelped: boolean("ai_helped").notNull().default(false),
    didWell: text("did_well").notNull(),
    workOn: text("work_on").notNull(),
    nextStep: text("next_step").notNull(),
    /** Why it was changed after an earlier version was shared. For teachers only. */
    reason: text("reason"),
    status: text("status", { enum: FEEDBACK_STATUSES })
      .notNull()
      .default("draft"),
    writtenByMembershipId: uuid("written_by_membership_id").notNull(),
    decidedByMembershipId: uuid("decided_by_membership_id"),
    decidedAt: moment("decided_at"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("feedback_versions_tenant_id_id_key").on(t.tenantId, t.id),
    unique("feedback_versions_version_key").on(
      t.tenantId,
      t.evaluationId,
      t.version,
    ),
    // `feedback_shares` points at this with the word "approved", so nothing else can be shared.
    unique("feedback_versions_status_key").on(
      t.tenantId,
      t.id,
      t.evaluationId,
      t.status,
    ),
    foreignKey({
      name: "feedback_versions_note_fk",
      columns: [t.tenantId, t.noteId, t.evaluationId],
      foreignColumns: [
        evaluationNotes.tenantId,
        evaluationNotes.id,
        evaluationNotes.evaluationId,
      ],
    }),
    authorFk("feedback_versions_written_by_fk", t, t.writtenByMembershipId),
    authorFk("feedback_versions_decided_by_fk", t, t.decidedByMembershipId),
    check(
      "feedback_versions_source_check",
      sql`${t.source} in ('teacher', 'ai') and (${t.source} <> 'ai' or ${t.aiHelped})`,
    ),
    check(
      "feedback_versions_status_check",
      sql`${t.status} in ('draft', 'approved', 'rejected', 'replaced')`,
    ),
    check(
      "feedback_versions_decided_check",
      sql`${t.status} not in ('approved', 'rejected') or (${t.decidedByMembershipId} is not null and ${t.decidedAt} is not null)`,
    ),
    check(
      "feedback_versions_content_check",
      sql`${t.didWell} <> '' or ${t.workOn} <> '' or ${t.nextStep} <> ''`,
    ),
    tenantIsolation(),
  ],
);

/** What students can see. Append-only; the newest share of an evaluation counts. */
export const feedbackShares = pgTable(
  "feedback_shares",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    evaluationId: uuid("evaluation_id").notNull(),
    feedbackVersionId: uuid("feedback_version_id").notNull(),
    /** Always "approved". It is part of the key below, which refuses any version that is not. */
    versionStatus: text("version_status", { enum: FEEDBACK_STATUSES })
      .notNull()
      .default("approved"),
    sharedByMembershipId: uuid("shared_by_membership_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("feedback_shares_tenant_id_id_key").on(t.tenantId, t.id),
    unique("feedback_shares_version_key").on(t.tenantId, t.feedbackVersionId),
    foreignKey({
      name: "feedback_shares_approved_version_fk",
      columns: [
        t.tenantId,
        t.feedbackVersionId,
        t.evaluationId,
        t.versionStatus,
      ],
      foreignColumns: [
        feedbackVersions.tenantId,
        feedbackVersions.id,
        feedbackVersions.evaluationId,
        feedbackVersions.status,
      ],
    }),
    authorFk("feedback_shares_shared_by_fk", t, t.sharedByMembershipId),
    index("feedback_shares_evaluation_idx").on(t.tenantId, t.evaluationId),
    check(
      "feedback_shares_approved_check",
      sql`${t.versionStatus} = 'approved'`,
    ),
    tenantIsolation(),
  ],
);

/**
 * A student opened what was shared with them, so it can leave their list "To do". A corrected version is a new share
 * and waits again. Only the student is ever shown this.
 */
export const feedbackOpenings = pgTable(
  "feedback_openings",
  {
    tenantId: uuid("tenant_id").notNull(),
    shareId: uuid("share_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({
      name: "feedback_openings_pk",
      columns: [t.tenantId, t.membershipId, t.shareId],
    }),
    foreignKey({
      name: "feedback_openings_share_fk",
      columns: [t.tenantId, t.shareId],
      foreignColumns: [feedbackShares.tenantId, feedbackShares.id],
    }),
    authorFk("feedback_openings_student_fk", t, t.membershipId),
    tenantIsolation(),
  ],
);

/**
 * One row for each request to a paid text model. The worst possible cost is written before the request and the real
 * cost after it, so the month can never cost more than its budget. Money is in millionths of the budget's currency.
 */
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    /** What it was for. Exactly one of these is set. */
    evaluationId: uuid("evaluation_id"),
    resourceId: uuid("resource_id"),
    practiceAttemptId: uuid("practice_attempt_id"),
    requestedByMembershipId: uuid("requested_by_membership_id").notNull(),
    model: text("model").notNull(),
    promptVersion: text("prompt_version").notNull(),
    status: text("status", { enum: ["reserved", "done", "failed"] })
      .notNull()
      .default("reserved"),
    reservedCost: bigint("reserved_cost", { mode: "number" }).notNull(),
    /** Null while it runs, and when the provider never said. The reserved cost counts then. */
    cost: bigint("cost", { mode: "number" }),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    createdAt: createdAt(),
    finishedAt: moment("finished_at"),
  },
  (t) => [
    unique("ai_usage_tenant_id_id_key").on(t.tenantId, t.id),
    foreignKey({
      name: "ai_usage_evaluation_fk",
      columns: [t.tenantId, t.evaluationId],
      foreignColumns: [evaluations.tenantId, evaluations.id],
    }),
    foreignKey({
      name: "ai_usage_resource_fk",
      columns: [t.tenantId, t.resourceId],
      foreignColumns: [learningResources.tenantId, learningResources.id],
    }),
    foreignKey({
      name: "ai_usage_practice_attempt_fk",
      columns: [t.tenantId, t.practiceAttemptId],
      foreignColumns: [practiceAttempts.tenantId, practiceAttempts.id],
    }),
    check(
      "ai_usage_purpose_check",
      sql`num_nonnulls(${t.evaluationId}, ${t.resourceId}, ${t.practiceAttemptId}) = 1`,
    ),
    authorFk("ai_usage_requested_by_fk", t, t.requestedByMembershipId),
    index("ai_usage_month_idx").on(t.tenantId, t.createdAt),
    check(
      "ai_usage_status_check",
      sql`${t.status} in ('reserved', 'done', 'failed')`,
    ),
    check(
      "ai_usage_cost_check",
      sql`${t.reservedCost} >= 0 and (${t.cost} is null or ${t.cost} >= 0)`,
    ),
    tenantIsolation(),
  ],
);

/** Where an AI draft came from: the quote behind each point, and what was removed. For teachers only, append-only. */
export const feedbackAiDetails = pgTable(
  "feedback_ai_details",
  {
    tenantId: uuid("tenant_id").notNull(),
    feedbackVersionId: uuid("feedback_version_id").notNull(),
    usageId: uuid("usage_id").notNull(),
    model: text("model").notNull(),
    promptVersion: text("prompt_version").notNull(),
    points: jsonb("points")
      .$type<{ part: "did_well" | "work_on"; text: string; quote: string }[]>()
      .notNull(),
    removed: jsonb("removed")
      .$type<{ text: string; why: string }[]>()
      .notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.feedbackVersionId] }),
    foreignKey({
      name: "feedback_ai_details_version_fk",
      columns: [t.tenantId, t.feedbackVersionId],
      foreignColumns: [feedbackVersions.tenantId, feedbackVersions.id],
    }),
    foreignKey({
      name: "feedback_ai_details_usage_fk",
      columns: [t.tenantId, t.usageId],
      foreignColumns: [aiUsage.tenantId, aiUsage.id],
    }),
    tenantIsolation(),
  ],
);

/**
 * Lesson material for one batch. Every teacher of the batch shares it. Students see only the published version.
 */
export const learningResources = pgTable(
  "learning_resources",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    batchId: uuid("batch_id").notNull(),
    title: text("title").notNull(),
    /** In the teacher's own words, such as "Beginners". */
    level: text("level"),
    createdByMembershipId: uuid("created_by_membership_id").notNull(),
    archivedAt: moment("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("learning_resources_tenant_id_id_key").on(t.tenantId, t.id),
    foreignKey({
      name: "learning_resources_batch_fk",
      columns: [t.tenantId, t.batchId],
      foreignColumns: [batches.tenantId, batches.id],
    }),
    authorFk("learning_resources_created_by_fk", t, t.createdByMembershipId),
    index("learning_resources_batch_idx").on(t.tenantId, t.batchId),
    tenantIsolation(),
  ],
);

/** What the material is made from: the teacher's description or the text of a PDF. Never changed, only added to. */
export const resourceSources = pgTable(
  "resource_sources",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    resourceId: uuid("resource_id").notNull(),
    kind: text("kind", { enum: ["description", "pdf"] }).notNull(),
    /** One text for each page. A description is one page. */
    pages: jsonb("pages").$type<string[]>().notNull(),
    fileName: text("file_name"),
    /** Where the file store keeps it. Never shown to anyone. */
    fileKey: text("file_key"),
    fileSize: integer("file_size"),
    addedByMembershipId: uuid("added_by_membership_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("resource_sources_tenant_id_id_key").on(t.tenantId, t.id),
    unique("resource_sources_resource_key").on(t.tenantId, t.id, t.resourceId),
    foreignKey({
      name: "resource_sources_resource_fk",
      columns: [t.tenantId, t.resourceId],
      foreignColumns: [learningResources.tenantId, learningResources.id],
    }),
    authorFk("resource_sources_added_by_fk", t, t.addedByMembershipId),
    index("resource_sources_resource_idx").on(t.tenantId, t.resourceId),
    check(
      "resource_sources_kind_check",
      sql`(${t.kind} = 'pdf' and ${t.fileName} is not null and ${t.fileKey} is not null and ${t.fileSize} is not null)
        or (${t.kind} = 'description' and ${t.fileName} is null and ${t.fileKey} is null and ${t.fileSize} is null)`,
    ),
    tenantIsolation(),
  ],
);

export const SECTION_KINDS = [
  "notes",
  "vocabulary",
  "grammar",
  "speaking",
  "role_play",
  "debate",
  "interview",
  "storytelling",
  "real_life",
] as const;
export type SectionKind = (typeof SECTION_KINDS)[number];
export type ResourceItem = {
  id: string;
  text: string;
  /** A meaning, an example or a hint. */
  more: string;
  by: "teacher" | "ai";
  /** Where it comes from. Always set for an item that AI wrote. */
  place: { sourceId: string; page: number; quote: string } | null;
};
export type ResourceSection = {
  key: string;
  kind: SectionKind;
  title: string;
  /** Goes up with every change, so two teachers do not overwrite each other. */
  rev: number;
  items: ResourceItem[];
  /** What AI wrote without a true source. For teachers only. */
  removed: { text: string; why: string }[];
  ai: { model: string; promptVersion: string } | null;
};

/** A draft may change. Once approved, its words are fixed; the migration adds the trigger. */
export const resourceVersions = pgTable(
  "resource_versions",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    resourceId: uuid("resource_id").notNull(),
    version: integer("version").notNull(),
    status: text("status", { enum: ["draft", "approved", "discarded"] })
      .notNull()
      .default("draft"),
    sections: jsonb("sections").$type<ResourceSection[]>().notNull(),
    writtenByMembershipId: uuid("written_by_membership_id").notNull(),
    decidedByMembershipId: uuid("decided_by_membership_id"),
    decidedAt: moment("decided_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("resource_versions_version_key").on(
      t.tenantId,
      t.resourceId,
      t.version,
    ),
    // `resource_publications` points at this with the word "approved", so nothing else can be published.
    unique("resource_versions_status_key").on(
      t.tenantId,
      t.id,
      t.resourceId,
      t.status,
    ),
    uniqueIndex("resource_versions_one_draft_key")
      .on(t.tenantId, t.resourceId)
      .where(sql`${t.status} = 'draft'`),
    foreignKey({
      name: "resource_versions_resource_fk",
      columns: [t.tenantId, t.resourceId],
      foreignColumns: [learningResources.tenantId, learningResources.id],
    }),
    authorFk("resource_versions_written_by_fk", t, t.writtenByMembershipId),
    authorFk("resource_versions_decided_by_fk", t, t.decidedByMembershipId),
    check(
      "resource_versions_status_check",
      sql`${t.status} in ('draft', 'approved', 'discarded')`,
    ),
    check(
      "resource_versions_decided_check",
      sql`(${t.status} = 'draft') = (${t.decidedAt} is null) and (${t.decidedAt} is null) = (${t.decidedByMembershipId} is null)`,
    ),
    tenantIsolation(),
  ],
);

/** What students of the batch can read. One at a time for each resource; ended ones stay as history. */
export const resourcePublications = pgTable(
  "resource_publications",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    resourceId: uuid("resource_id").notNull(),
    versionId: uuid("version_id").notNull(),
    /** Always "approved". It is part of the link to the version, so the database refuses a draft. */
    versionStatus: text("version_status", { enum: ["approved"] })
      .notNull()
      .default("approved"),
    /** The PDF students may open too, when the teacher chose it. */
    fileSourceId: uuid("file_source_id"),
    publishedByMembershipId: uuid("published_by_membership_id").notNull(),
    publishedAt: moment("published_at").notNull().defaultNow(),
    endedAt: moment("ended_at"),
  },
  (t) => [
    foreignKey({
      name: "resource_publications_version_fk",
      columns: [t.tenantId, t.versionId, t.resourceId, t.versionStatus],
      foreignColumns: [
        resourceVersions.tenantId,
        resourceVersions.id,
        resourceVersions.resourceId,
        resourceVersions.status,
      ],
    }),
    foreignKey({
      name: "resource_publications_file_fk",
      columns: [t.tenantId, t.fileSourceId, t.resourceId],
      foreignColumns: [
        resourceSources.tenantId,
        resourceSources.id,
        resourceSources.resourceId,
      ],
    }),
    authorFk("resource_publications_by_fk", t, t.publishedByMembershipId),
    uniqueIndex("resource_publications_one_key")
      .on(t.tenantId, t.resourceId)
      .where(sql`${t.endedAt} is null`),
    check(
      "resource_publications_status_check",
      sql`${t.versionStatus} = 'approved'`,
    ),
    tenantIsolation(),
  ],
);

/** A choice is marked by the server. "Open" ones are read by a teacher. */
export const CHOICE_KINDS = ["mcq", "true_false", "vocabulary"] as const;
export const OPEN_KINDS = ["short_answer", "correction", "scenario"] as const;
export const QUESTION_KINDS = [...CHOICE_KINDS, ...OPEN_KINDS] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];
export const DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** The question bank of a course. Quizzes copy from it, so a change here never changes a quiz that was made. */
export const questions = pgTable(
  "questions",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    courseId: uuid("course_id").notNull(),
    kind: text("kind", { enum: QUESTION_KINDS }).notNull(),
    /** What it checks, in the teacher's words, such as "Polite requests". */
    topic: text("topic").notNull(),
    difficulty: text("difficulty", { enum: DIFFICULTIES }).notNull(),
    prompt: text("prompt").notNull(),
    /** Null for an open question. */
    choices: jsonb("choices").$type<string[]>(),
    createdByMembershipId: uuid("created_by_membership_id").notNull(),
    archivedAt: moment("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("questions_tenant_id_id_key").on(t.tenantId, t.id),
    foreignKey({
      name: "questions_course_fk",
      columns: [t.tenantId, t.courseId],
      foreignColumns: [courses.tenantId, courses.id],
    }),
    authorFk("questions_created_by_fk", t, t.createdByMembershipId),
    index("questions_course_idx").on(t.tenantId, t.courseId, t.topic),
    check(
      "questions_kind_check",
      sql`(${t.kind} in ('mcq', 'true_false', 'vocabulary') and ${t.choices} is not null)
        or (${t.kind} in ('short_answer', 'correction', 'scenario') and ${t.choices} is null)`,
    ),
    check(
      "questions_difficulty_check",
      sql`${t.difficulty} in ('easy', 'medium', 'hard')`,
    ),
    tenantIsolation(),
  ],
);

export type AnswerKey = {
  /** The place of the right choice, from 0. Null for an open question. */
  correct: number | null;
  /** An example of a good answer, for an open question. */
  example: string;
  /** Shown to students after the quiz has closed. */
  explanation: string;
};

/** Apart from the questions, so nothing that reads a question can take its answer along by accident. */
export const questionKeys = pgTable(
  "question_keys",
  {
    tenantId: uuid("tenant_id").notNull(),
    questionId: uuid("question_id").notNull(),
    key: jsonb("key").$type<AnswerKey>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.questionId] }),
    foreignKey({
      name: "question_keys_question_fk",
      columns: [t.tenantId, t.questionId],
      foreignColumns: [questions.tenantId, questions.id],
    }),
    tenantIsolation(),
  ],
);

/** So many questions of this topic, difficulty and way of answering in every set. */
export type QuizPart = {
  topic: string;
  difficulty: Difficulty;
  open: boolean;
  count: number;
};

export const quizzes = pgTable(
  "quizzes",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    batchId: uuid("batch_id").notNull(),
    title: text("title").notNull(),
    minutes: smallint("minutes").notNull(),
    opensAt: moment("opens_at").notNull(),
    closesAt: moment("closes_at").notNull(),
    parts: jsonb("parts").$type<QuizPart[]>().notNull(),
    createdByMembershipId: uuid("created_by_membership_id").notNull(),
    /** From here on students can see it, and its questions are fixed. */
    publishedAt: moment("published_at"),
    archivedAt: moment("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("quizzes_tenant_id_id_key").on(t.tenantId, t.id),
    foreignKey({
      name: "quizzes_batch_fk",
      columns: [t.tenantId, t.batchId],
      foreignColumns: [batches.tenantId, batches.id],
    }),
    authorFk("quizzes_created_by_fk", t, t.createdByMembershipId),
    index("quizzes_batch_idx").on(t.tenantId, t.batchId),
    check("quizzes_minutes_check", sql`${t.minutes} between 1 and 180`),
    check("quizzes_times_check", sql`${t.closesAt} > ${t.opensAt}`),
    tenantIsolation(),
  ],
);

export type QuizQuestion = {
  id: string;
  kind: QuestionKind;
  topic: string;
  difficulty: Difficulty;
  prompt: string;
  choices: string[] | null;
};

/** One set of questions, copied from the bank. The migration adds the trigger that fixes it at publishing. */
export const quizVariants = pgTable(
  "quiz_variants",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    quizId: uuid("quiz_id").notNull(),
    /** "A", "B", "C". */
    label: text("label").notNull(),
    questions: jsonb("questions").$type<QuizQuestion[]>().notNull(),
  },
  (t) => [
    unique("quiz_variants_tenant_id_id_key").on(t.tenantId, t.id),
    unique("quiz_variants_quiz_key").on(t.tenantId, t.id, t.quizId),
    unique("quiz_variants_label_key").on(t.tenantId, t.quizId, t.label),
    foreignKey({
      name: "quiz_variants_quiz_fk",
      columns: [t.tenantId, t.quizId],
      foreignColumns: [quizzes.tenantId, quizzes.id],
    }),
    tenantIsolation(),
  ],
);

/** The answers to one set, by question id. Student pages may read it only after the quiz has closed. */
export const quizKeys = pgTable(
  "quiz_keys",
  {
    tenantId: uuid("tenant_id").notNull(),
    variantId: uuid("variant_id").notNull(),
    keys: jsonb("keys").$type<Record<string, AnswerKey>>().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.variantId] }),
    foreignKey({
      name: "quiz_keys_variant_fk",
      columns: [t.tenantId, t.variantId],
      foreignColumns: [quizVariants.tenantId, quizVariants.id],
    }).onDelete("cascade"),
    tenantIsolation(),
  ],
);

/** One try by one student. The set they had is part of it. */
export const quizAttempts = pgTable(
  "quiz_attempts",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    quizId: uuid("quiz_id").notNull(),
    variantId: uuid("variant_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    number: smallint("number").notNull(),
    /** Null when a teacher allowed another try and the student has not begun. */
    startedAt: moment("started_at"),
    /** After this moment nothing is accepted. */
    dueAt: moment("due_at"),
    submittedAt: moment("submitted_at"),
    /** Every try after the first needs a teacher and a reason. */
    allowedByMembershipId: uuid("allowed_by_membership_id"),
    reason: text("reason"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("quiz_attempts_tenant_id_id_key").on(t.tenantId, t.id),
    unique("quiz_attempts_number_key").on(
      t.tenantId,
      t.quizId,
      t.membershipId,
      t.number,
    ),
    foreignKey({
      name: "quiz_attempts_variant_fk",
      columns: [t.tenantId, t.variantId, t.quizId],
      foreignColumns: [
        quizVariants.tenantId,
        quizVariants.id,
        quizVariants.quizId,
      ],
    }),
    authorFk("quiz_attempts_student_fk", t, t.membershipId),
    authorFk("quiz_attempts_allowed_by_fk", t, t.allowedByMembershipId),
    index("quiz_attempts_student_idx").on(t.tenantId, t.membershipId),
    check(
      "quiz_attempts_reason_check",
      sql`(${t.number} = 1) = (${t.allowedByMembershipId} is null) and (${t.allowedByMembershipId} is null) = (${t.reason} is null)`,
    ),
    check(
      "quiz_attempts_times_check",
      sql`(${t.startedAt} is null) = (${t.dueAt} is null) and (${t.submittedAt} is null or ${t.startedAt} is not null)`,
    ),
    tenantIsolation(),
  ],
);

export const quizAnswers = pgTable(
  "quiz_answers",
  {
    tenantId: uuid("tenant_id").notNull(),
    attemptId: uuid("attempt_id").notNull(),
    questionId: uuid("question_id").notNull(),
    /** One of the two is set. */
    choice: smallint("choice"),
    text: text("text"),
    savedAt: moment("saved_at").notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.attemptId, t.questionId] }),
    foreignKey({
      name: "quiz_answers_attempt_fk",
      columns: [t.tenantId, t.attemptId],
      foreignColumns: [quizAttempts.tenantId, quizAttempts.id],
    }),
    check(
      "quiz_answers_one_check",
      sql`num_nonnulls(${t.choice}, ${t.text}) = 1`,
    ),
    tenantIsolation(),
  ],
);

export const RESULTS = ["right", "partly", "wrong"] as const;
export type Result = (typeof RESULTS)[number];

/** What a teacher decided about an open answer. Append-only: a correction is a new version with a reason. */
export const quizMarks = pgTable(
  "quiz_marks",
  {
    tenantId: uuid("tenant_id").notNull(),
    attemptId: uuid("attempt_id").notNull(),
    questionId: uuid("question_id").notNull(),
    version: integer("version").notNull(),
    result: text("result", { enum: RESULTS }).notNull(),
    /** For the student. */
    comment: text("comment").notNull().default(""),
    /** For teachers. Needed from the second version on. */
    reason: text("reason"),
    markedByMembershipId: uuid("marked_by_membership_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({
      columns: [t.tenantId, t.attemptId, t.questionId, t.version],
    }),
    foreignKey({
      name: "quiz_marks_answer_fk",
      columns: [t.tenantId, t.attemptId, t.questionId],
      foreignColumns: [
        quizAnswers.tenantId,
        quizAnswers.attemptId,
        quizAnswers.questionId,
      ],
    }),
    authorFk("quiz_marks_marked_by_fk", t, t.markedByMembershipId),
    check(
      "quiz_marks_result_check",
      sql`${t.result} in ('right', 'partly', 'wrong')`,
    ),
    check(
      "quiz_marks_reason_check",
      sql`(${t.version} = 1) = (${t.reason} is null)`,
    ),
    tenantIsolation(),
  ],
);

/** A question a teacher asked one student in class. Not a quiz, not a mark, and only for teachers. */
export const oralQuestions = pgTable(
  "oral_questions",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    batchId: uuid("batch_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    askedOn: date("asked_on").notNull(),
    topic: text("topic").notNull(),
    question: text("question").notNull().default(""),
    result: text("result", { enum: RESULTS }).notNull(),
    askedByMembershipId: uuid("asked_by_membership_id").notNull(),
    /** Entered by mistake. It stays, struck out, with the reason. */
    withdrawnAt: moment("withdrawn_at"),
    withdrawnReason: text("withdrawn_reason"),
    createdAt: createdAt(),
  },
  (t) => [
    foreignKey({
      name: "oral_questions_batch_fk",
      columns: [t.tenantId, t.batchId],
      foreignColumns: [batches.tenantId, batches.id],
    }),
    authorFk("oral_questions_student_fk", t, t.membershipId),
    authorFk("oral_questions_asked_by_fk", t, t.askedByMembershipId),
    index("oral_questions_batch_idx").on(t.tenantId, t.batchId, t.askedOn),
    check(
      "oral_questions_result_check",
      sql`${t.result} in ('right', 'partly', 'wrong')`,
    ),
    check(
      "oral_questions_withdrawn_check",
      sql`(${t.withdrawnAt} is null) = (${t.withdrawnReason} is null)`,
    ),
    tenantIsolation(),
  ],
);

/** "speaking": a prompt with a countdown, answered in writing. The others are checked against the teacher's answers. */
export const PRACTICE_KINDS = [
  "sentence",
  "grammar",
  "vocabulary",
  "speaking",
] as const;
export type PracticeKind = (typeof PRACTICE_KINDS)[number];

export type PracticeItem = {
  id: string;
  prompt: string;
  /** Only for vocabulary. */
  choices: string[] | null;
  /** The answers the teacher has checked. Empty for a speaking prompt. */
  accepted: string[];
  /** A good answer written by the teacher, for a speaking prompt. */
  example: string;
  explanation: string;
};

/** A short practice of one kind. It belongs to a course, and its teachers share it. */
export const practiceTasks = pgTable(
  "practice_tasks",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    courseId: uuid("course_id").notNull(),
    kind: text("kind", { enum: PRACTICE_KINDS }).notNull(),
    title: text("title").notNull(),
    /** The same words as in quizzes, so that a next step can be found. */
    topic: text("topic").notNull(),
    /** The countdown for each speaking prompt. Null for the other kinds. */
    seconds: smallint("seconds"),
    items: jsonb("items").$type<PracticeItem[]>().notNull(),
    /** Goes up with every change, so nobody is checked against words they did not see. */
    rev: integer("rev").notNull().default(1),
    /** From here on every student of the course may choose it. */
    openedAt: moment("opened_at"),
    archivedAt: moment("archived_at"),
    createdByMembershipId: uuid("created_by_membership_id").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique("practice_tasks_tenant_id_id_key").on(t.tenantId, t.id),
    foreignKey({
      name: "practice_tasks_course_fk",
      columns: [t.tenantId, t.courseId],
      foreignColumns: [courses.tenantId, courses.id],
    }),
    authorFk("practice_tasks_created_by_fk", t, t.createdByMembershipId),
    index("practice_tasks_course_idx").on(t.tenantId, t.courseId),
    check(
      "practice_tasks_kind_check",
      sql`${t.kind} in ('sentence', 'grammar', 'vocabulary', 'speaking')`,
    ),
    check(
      "practice_tasks_seconds_check",
      sql`(${t.kind} = 'speaking') = (${t.seconds} is not null) and (${t.seconds} is null or ${t.seconds} between 15 and 600)`,
    ),
    tenantIsolation(),
  ],
);

/** Given to a whole batch, or to one student of it. */
export const practiceAssignments = pgTable(
  "practice_assignments",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    taskId: uuid("task_id").notNull(),
    batchId: uuid("batch_id").notNull(),
    /** Null for the whole batch. */
    membershipId: uuid("membership_id"),
    dueOn: date("due_on"),
    /** For the student. */
    note: text("note").notNull().default(""),
    assignedByMembershipId: uuid("assigned_by_membership_id").notNull(),
    endedAt: moment("ended_at"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("practice_assignments_tenant_id_id_key").on(t.tenantId, t.id),
    foreignKey({
      name: "practice_assignments_task_fk",
      columns: [t.tenantId, t.taskId],
      foreignColumns: [practiceTasks.tenantId, practiceTasks.id],
    }),
    foreignKey({
      name: "practice_assignments_batch_fk",
      columns: [t.tenantId, t.batchId],
      foreignColumns: [batches.tenantId, batches.id],
    }),
    authorFk("practice_assignments_student_fk", t, t.membershipId),
    authorFk("practice_assignments_by_fk", t, t.assignedByMembershipId),
    uniqueIndex("practice_assignments_one_key")
      .on(
        t.tenantId,
        t.taskId,
        t.batchId,
        sql`coalesce(${t.membershipId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
      )
      .where(sql`${t.endedAt} is null`),
    tenantIsolation(),
  ],
);

/** What a student handed in, with the task as they saw it. Append-only: a retry is a new attempt. */
export const practiceAttempts = pgTable(
  "practice_attempts",
  {
    /** Made by the browser, so handing in twice on a bad connection is one attempt. */
    id: uuid("id").primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    taskId: uuid("task_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    items: jsonb("items").$type<PracticeItem[]>().notNull(),
    /** By item id. */
    answers: jsonb("answers").$type<Record<string, string>>().notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("practice_attempts_tenant_id_id_key").on(t.tenantId, t.id),
    foreignKey({
      name: "practice_attempts_task_fk",
      columns: [t.tenantId, t.taskId],
      foreignColumns: [practiceTasks.tenantId, practiceTasks.id],
    }),
    authorFk("practice_attempts_student_fk", t, t.membershipId),
    index("practice_attempts_student_idx").on(
      t.tenantId,
      t.membershipId,
      t.createdAt,
    ),
    tenantIsolation(),
  ],
);

export const PRACTICE_AI_ABOUT = [
  "relevance",
  "structure",
  "grammar",
  "vocabulary",
] as const;
export type PracticeAiPoint = {
  about: (typeof PRACTICE_AI_ABOUT)[number];
  text: string;
  /** The student's own words that it is about. */
  quote: string;
};

/** Written by AI about one attempt. In its own table: it is never a teacher's feedback, a mark or a result. */
export const practiceAiFeedback = pgTable(
  "practice_ai_feedback",
  {
    tenantId: uuid("tenant_id").notNull(),
    attemptId: uuid("attempt_id").notNull(),
    usageId: uuid("usage_id").notNull(),
    model: text("model").notNull(),
    promptVersion: text("prompt_version").notNull(),
    points: jsonb("points").$type<PracticeAiPoint[]>().notNull(),
    tryNext: text("try_next").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.tenantId, t.attemptId] }),
    foreignKey({
      name: "practice_ai_feedback_attempt_fk",
      columns: [t.tenantId, t.attemptId],
      foreignColumns: [practiceAttempts.tenantId, practiceAttempts.id],
    }),
    foreignKey({
      name: "practice_ai_feedback_usage_fk",
      columns: [t.tenantId, t.usageId],
      foreignColumns: [aiUsage.tenantId, aiUsage.id],
    }),
    tenantIsolation(),
  ],
);

/**
 * What a teacher did with a suggested next step. The suggestions themselves are worked out from the records each time,
 * so only this is stored. Append-only: the newest row for a key counts.
 */
export const growthStepChanges = pgTable(
  "growth_step_changes",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    /** The student. */
    membershipId: uuid("membership_id").notNull(),
    /** What the suggestion rests on, such as "quiz:<id>:<topic>". */
    key: text("key").notNull(),
    change: text("change", {
      enum: ["changed", "removed", "restored"],
    }).notNull(),
    /** The teacher's words, when it was changed. */
    text: text("text"),
    changedByMembershipId: uuid("changed_by_membership_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    authorFk("growth_step_changes_student_fk", t, t.membershipId),
    authorFk("growth_step_changes_by_fk", t, t.changedByMembershipId),
    index("growth_step_changes_student_idx").on(
      t.tenantId,
      t.membershipId,
      t.createdAt,
    ),
    check(
      "growth_step_changes_change_check",
      sql`${t.change} in ('changed', 'removed', 'restored') and (${t.change} = 'changed') = (${t.text} is not null)`,
    ),
    tenantIsolation(),
  ],
);

/** Something the Director or a teacher says to a batch or to everyone, inside WellTalk only. */
export const announcements = pgTable(
  "announcements",
  {
    /** Made by the browser, so publishing twice on a bad connection is one announcement. */
    id: uuid("id").primaryKey(),
    tenantId: uuid("tenant_id").notNull(),
    /** Null for everyone at the institute. It never changes, because people have read it. */
    batchId: uuid("batch_id"),
    writtenByMembershipId: uuid("written_by_membership_id").notNull(),
    takenDownAt: moment("taken_down_at"),
    takenDownByMembershipId: uuid("taken_down_by_membership_id"),
    createdAt: createdAt(),
  },
  (t) => [
    unique("announcements_tenant_id_id_key").on(t.tenantId, t.id),
    foreignKey({
      name: "announcements_batch_fk",
      columns: [t.tenantId, t.batchId],
      foreignColumns: [batches.tenantId, batches.id],
    }),
    authorFk("announcements_written_by_fk", t, t.writtenByMembershipId),
    authorFk("announcements_taken_down_by_fk", t, t.takenDownByMembershipId),
    index("announcements_batch_idx").on(t.tenantId, t.batchId),
    check(
      "announcements_taken_down_check",
      sql`(${t.takenDownAt} is null) = (${t.takenDownByMembershipId} is null)`,
    ),
    tenantIsolation(),
  ],
);

/** The words. Append-only: a correction is a new version, and the newest one is shown. */
export const announcementVersions = pgTable(
  "announcement_versions",
  {
    id: id(),
    tenantId: uuid("tenant_id").notNull(),
    announcementId: uuid("announcement_id").notNull(),
    version: integer("version").notNull(),
    title: text("title").notNull(),
    text: text("text").notNull(),
    /** The last day it is shown. Null until someone takes it down. */
    lastDay: date("last_day"),
    writtenByMembershipId: uuid("written_by_membership_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    unique("announcement_versions_tenant_id_id_key").on(t.tenantId, t.id),
    unique("announcement_versions_version_key").on(
      t.tenantId,
      t.announcementId,
      t.version,
    ),
    foreignKey({
      name: "announcement_versions_announcement_fk",
      columns: [t.tenantId, t.announcementId],
      foreignColumns: [announcements.tenantId, announcements.id],
    }),
    authorFk("announcement_versions_written_by_fk", t, t.writtenByMembershipId),
    tenantIsolation(),
  ],
);

/** Who opened which version. It is only ever counted for the writer, and shows the reader what is new. */
export const announcementOpenings = pgTable(
  "announcement_openings",
  {
    tenantId: uuid("tenant_id").notNull(),
    versionId: uuid("version_id").notNull(),
    membershipId: uuid("membership_id").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({
      name: "announcement_openings_pk",
      columns: [t.tenantId, t.versionId, t.membershipId],
    }),
    foreignKey({
      name: "announcement_openings_version_fk",
      columns: [t.tenantId, t.versionId],
      foreignColumns: [announcementVersions.tenantId, announcementVersions.id],
    }),
    authorFk("announcement_openings_reader_fk", t, t.membershipId),
    tenantIsolation(),
  ],
);

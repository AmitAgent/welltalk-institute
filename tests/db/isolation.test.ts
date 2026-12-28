import type { Client } from "pg";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, type AppDatabase } from "@/db/database";
import { appUrl, connect, createInstitute, ownerUrl } from "./world";
import type { Institute } from "./world";

let a: Institute;
let b: Institute;
let app: Client;
let owner: Client;
let database: AppDatabase;
/** Every table an institute owns, read from the database so a new table cannot be forgotten. */
let tables: { name: string; key: string }[];

beforeAll(async () => {
  [a, b] = await Promise.all([createInstitute(), createInstitute()]);
  app = await connect(appUrl());
  owner = await connect(ownerUrl());
  database = createDatabase(appUrl(), 1);
  const { rows } = await owner.query<{ name: string }>(`
    select table_name as name from information_schema.columns
    where table_schema = 'public' and column_name = 'tenant_id' order by 1`);
  tables = [
    { name: "tenants", key: "id" },
    ...rows.map(({ name }) => ({ name, key: "tenant_id" })),
  ];
});
afterAll(async () => {
  await Promise.all([app?.end(), owner?.end(), database?.close()]);
});

/** Runs as the app inside an institute's scope, then undoes everything. */
async function asInstitute<T>(tenantId: string, work: () => Promise<T>) {
  await app.query("begin");
  try {
    await app.query("select set_config('app.tenant_id', $1, true)", [tenantId]);
    return await work();
  } finally {
    await app.query("rollback");
  }
}
const count = async (client: Client, table: string, where = "true") =>
  Number(
    (await client.query(`select count(*) as n from "${table}" where ${where}`))
      .rows[0].n,
  );

describe("the app's database role", () => {
  it("is restricted, and the owner is recognised as not restricted", async () => {
    expect((await app.query("select current_user")).rows[0]).toEqual({
      current_user: "welltalk_app",
    });
    expect(await database.isRestricted()).toBe(true);
    const asOwner = createDatabase(ownerUrl(), 1);
    expect(await asOwner.isRestricted()).toBe(false);
    await asOwner.close();
  });

  it("cannot change tables, switch security off, or delete a login", async () => {
    for (const statement of [
      "create table intruder (id int)",
      "alter table memberships disable row level security",
      "truncate memberships",
      "set role welltalk_owner",
      "delete from users",
      "delete from accounts",
      "select * from drizzle.__drizzle_migrations",
    ])
      await expect(app.query(statement), statement).rejects.toThrow(
        /permission denied|must be owner/,
      );
  });
});

describe("every institute table", () => {
  it("has row-level security enabled and forced, with the isolation policy only", async () => {
    expect(tables.length).toBeGreaterThanOrEqual(4);
    for (const { name } of tables) {
      const { rows } = await owner.query(
        `select relrowsecurity as enabled, relforcerowsecurity as forced,
           (select array_agg(policyname::text) from pg_policies
            where schemaname = 'public' and tablename = $1) as policies
         from pg_class where oid = to_regclass('public.' || $1)`,
        [name],
      );
      expect(rows[0], name).toEqual({
        enabled: true,
        forced: true,
        policies: ["tenant_isolation"],
      });
    }
  });

  it("links to other institute tables only through keys that include tenant_id", async () => {
    const { rows } = await owner.query<{ name: string; ok: boolean }>(`
      select k.conname as name, exists (
        select from unnest(k.conkey, k.confkey) as pair(source, target)
        join pg_attribute s on s.attrelid = k.conrelid and s.attnum = pair.source
        join pg_attribute t on t.attrelid = k.confrelid and t.attnum = pair.target
        where s.attname = 'tenant_id' and t.attname = 'tenant_id') as ok
      from pg_constraint k
      where k.contype = 'f' and k.connamespace = 'public'::regnamespace
        and exists (select from pg_attribute where attrelid = k.conrelid and attname = 'tenant_id')
        and exists (select from pg_attribute where attrelid = k.confrelid and attname = 'tenant_id')`);
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows.filter((row) => !row.ok)).toEqual([]);
  });

  it("returns zero rows without an institute scope, even to the owner", async () => {
    for (const { name } of tables) {
      expect(await count(app, name), name).toBe(0);
      expect(await count(owner, name), name).toBe(0);
    }
  });

  it("shows an institute its own rows and none of another's", async () => {
    await asInstitute(a.tenantId, async () => {
      for (const { name, key } of tables) {
        expect(await count(app, name), name).toBeGreaterThan(0);
        expect(await count(app, name, `${key} <> '${a.tenantId}'`), name).toBe(
          0,
        );
      }
    });
  });
});

describe("writing across institutes", () => {
  it("refuses a new row for another institute", async () => {
    const inserts: [string, string[]][] = [
      [
        "insert into memberships (tenant_id, user_id, name) values ($1, $2, 'Sample')",
        [b.tenantId, a.userId],
      ],
      [
        "insert into membership_roles (tenant_id, membership_id, role) values ($1, $2, 'director')",
        [b.tenantId, b.membershipId],
      ],
      [
        "insert into audit_logs (tenant_id, action, resource_type, resource_id) values ($1, 'x.y', 'x', $2)",
        [b.tenantId, b.membershipId],
      ],
      [
        "insert into access_links (tenant_id, membership_id, purpose, token_hash, expires_at) values ($1, $2, 'invitation', 'x', now())",
        [b.tenantId, b.membershipId],
      ],
      [
        "insert into courses (tenant_id, name) values ($1, 'x') returning $2::uuid",
        [b.tenantId, b.membershipId],
      ],
      [
        "insert into batch_enrollments (tenant_id, membership_id, batch_id, starts_on) values ($1, $2, $3, '2026-01-01')",
        [b.tenantId, b.membershipId, b.batchId],
      ],
      [
        "insert into teacher_assignments (tenant_id, membership_id, batch_id, starts_on) values ($1, $2, $3, '2026-01-01')",
        [b.tenantId, b.membershipId, b.batchId],
      ],
      [
        "insert into student_profiles (tenant_id, membership_id, phone) values ($1, $2, '0000000000')",
        [b.tenantId, b.membershipId],
      ],
      [
        `insert into guardian_consents (tenant_id, membership_id, recorded_by_membership_id, sequence, event,
           guardian_name, relationship, method, happened_on, wording_version)
         values ($1, $2, $2, 9, 'given', 'x', 'mother', 'in_person', '2026-01-01', 'x')`,
        [b.tenantId, b.membershipId],
      ],
      [
        `insert into activities (tenant_id, created_by_membership_id, batch_id, title, type, held_on, mode)
         values ($1, $2, $3, 'x', 'x', '2026-01-01', 'group')`,
        [b.tenantId, b.membershipId, b.batchId],
      ],
      [
        "insert into activity_groups (tenant_id, activity_id, name, position) values ($1, $2, 'x', 1)",
        [b.tenantId, b.activityId],
      ],
      [
        "insert into activity_participants (tenant_id, membership_id, activity_id) values ($1, $2, $3)",
        [b.tenantId, b.membershipId, b.activityId],
      ],
      [
        "insert into evaluations (tenant_id, activity_id, participant_id) values ($1, $2, $3)",
        [b.tenantId, b.activityId, b.participantId],
      ],
      [
        `insert into evaluation_notes (tenant_id, evaluation_id, written_by_membership_id, version, note, reason)
         values ($1, $2, $3, 2, 'x', 'x')`,
        [b.tenantId, b.evaluationId, b.membershipId],
      ],
      [
        `insert into feedback_versions (tenant_id, evaluation_id, note_id, written_by_membership_id, version, source,
           did_well, work_on, next_step)
         values ($1, $2, $3, $4, 2, 'teacher', 'x', '', '')`,
        [b.tenantId, b.evaluationId, b.noteId, b.membershipId],
      ],
      [
        `insert into ai_usage (tenant_id, evaluation_id, requested_by_membership_id, model, prompt_version, reserved_cost)
         values ($1, $2, $3, 'x', 'x', 0)`,
        [b.tenantId, b.evaluationId, b.membershipId],
      ],
      [
        `insert into feedback_ai_details (tenant_id, feedback_version_id, usage_id, model, prompt_version, points, removed)
         values ($1, $2, $2, 'x', 'x', '[]', '[]')`,
        [b.tenantId, b.noteId],
      ],
      [
        `insert into feedback_shares (tenant_id, evaluation_id, feedback_version_id, shared_by_membership_id)
         values ($1, $2, $3, $4)`,
        [b.tenantId, b.evaluationId, b.noteId, b.membershipId],
      ],
      [
        "insert into learning_resources (tenant_id, batch_id, created_by_membership_id, title) values ($1, $2, $3, 'x')",
        [b.tenantId, b.batchId, b.membershipId],
      ],
      [
        `insert into resource_sources (tenant_id, resource_id, added_by_membership_id, kind, pages)
         values ($1, $2, $3, 'description', '["x"]')`,
        [b.tenantId, b.resourceId, b.membershipId],
      ],
      [
        `insert into resource_versions (tenant_id, resource_id, written_by_membership_id, version, sections)
         values ($1, $2, $3, 2, '[]')`,
        [b.tenantId, b.resourceId, b.membershipId],
      ],
      [
        `insert into resource_publications (tenant_id, resource_id, version_id, published_by_membership_id)
         values ($1, $2, $3, $4)`,
        [b.tenantId, b.resourceId, b.versionId, b.membershipId],
      ],
      [
        `insert into questions (tenant_id, course_id, created_by_membership_id, kind, topic, difficulty, prompt)
         values ($1, $2, $3, 'short_answer', 'x', 'easy', 'x')`,
        [b.tenantId, b.courseId, b.membershipId],
      ],
      [
        "insert into question_keys (tenant_id, question_id, key) values ($1, $2, '{}')",
        [b.tenantId, b.questionId],
      ],
      [
        `insert into quizzes (tenant_id, batch_id, created_by_membership_id, title, minutes, opens_at, closes_at, parts)
         values ($1, $2, $3, 'x', 5, now(), now() + interval '1 hour', '[]')`,
        [b.tenantId, b.batchId, b.membershipId],
      ],
      [
        "insert into quiz_variants (tenant_id, quiz_id, label, questions) values ($1, $2, 'B', '[]')",
        [b.tenantId, b.quizId],
      ],
      [
        "insert into quiz_keys (tenant_id, variant_id, keys) values ($1, $2, '{}')",
        [b.tenantId, b.variantId],
      ],
      [
        "insert into quiz_attempts (tenant_id, quiz_id, variant_id, membership_id, number) values ($1, $2, $3, $4, 1)",
        [b.tenantId, b.quizId, b.variantId, b.membershipId],
      ],
      [
        "insert into quiz_answers (tenant_id, attempt_id, question_id, text) values ($1, $2, $3, 'x')",
        [b.tenantId, b.attemptId, b.questionId],
      ],
      [
        `insert into quiz_marks (tenant_id, attempt_id, question_id, version, result, marked_by_membership_id, reason)
         values ($1, $2, $3, 2, 'right', $4, 'x')`,
        [b.tenantId, b.attemptId, b.questionId, b.membershipId],
      ],
      [
        `insert into oral_questions (tenant_id, batch_id, membership_id, asked_by_membership_id, asked_on, topic, result)
         values ($1, $2, $3, $3, '2026-01-01', 'x', 'right')`,
        [b.tenantId, b.batchId, b.membershipId],
      ],
      [
        `insert into growth_step_changes (tenant_id, membership_id, key, change, changed_by_membership_id)
         values ($1, $2, 'x', 'removed', $2)`,
        [b.tenantId, b.membershipId],
      ],
      [
        `insert into practice_tasks (tenant_id, course_id, created_by_membership_id, kind, title, topic, items)
         values ($1, $2, $3, 'grammar', 'x', 'x', '[]')`,
        [b.tenantId, b.courseId, b.membershipId],
      ],
      [
        `insert into practice_assignments (tenant_id, task_id, batch_id, membership_id, assigned_by_membership_id)
         values ($1, $2, $3, $4, $4)`,
        [b.tenantId, b.taskId, b.batchId, b.membershipId],
      ],
      [
        `insert into practice_attempts (id, tenant_id, task_id, membership_id, items, answers)
         values (gen_random_uuid(), $1, $2, $3, '[]', '{}')`,
        [b.tenantId, b.taskId, b.membershipId],
      ],
      [
        `insert into practice_ai_feedback (tenant_id, attempt_id, usage_id, model, prompt_version, points, try_next)
         values ($1, $2, $3, 'x', 'x', '[]', '')`,
        [b.tenantId, b.practiceAttemptId, b.usageId],
      ],
    ];
    for (const [statement, values] of inserts)
      await expect(
        asInstitute(a.tenantId, () => app.query(statement, values)),
        statement,
      ).rejects.toThrow(/row-level security/);
  });

  it("cannot change, move or remove another institute's rows", async () => {
    const changed = await asInstitute(a.tenantId, () =>
      app.query("update memberships set ended_at = now() where id = $1", [
        b.membershipId,
      ]),
    );
    expect(changed.rowCount).toBe(0);
    const removed = await asInstitute(a.tenantId, () =>
      app.query("delete from membership_roles where membership_id = $1", [
        b.membershipId,
      ]),
    );
    expect(removed.rowCount).toBe(0);
    await expect(
      asInstitute(a.tenantId, () =>
        app.query("update memberships set tenant_id = $1 where id = $2", [
          b.tenantId,
          a.membershipId,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it("refuses to link a row to another institute's record", async () => {
    await expect(
      asInstitute(a.tenantId, () =>
        app.query(
          "insert into membership_roles (tenant_id, membership_id, role) values ($1, $2, 'director')",
          [a.tenantId, b.membershipId],
        ),
      ),
    ).rejects.toThrow(/membership_roles_membership_fk/);
  });
});

describe("withTenant", () => {
  // The pool has one connection, so each step reuses the one before it.
  const seen = (tenantId: string) =>
    database.withTenant(tenantId, async ({ tx }) => {
      const { rows } = await tx.execute<{ tenant_id: string }>(
        sql`select distinct tenant_id from memberships`,
      );
      return rows.map((row) => row.tenant_id);
    });

  it("limits each transaction to its institute on a shared connection", async () => {
    expect(await seen(a.tenantId)).toEqual([a.tenantId]);
    expect(await seen(b.tenantId)).toEqual([b.tenantId]);
    expect(await Promise.all([seen(a.tenantId), seen(b.tenantId)])).toEqual([
      [a.tenantId],
      [b.tenantId],
    ]);
  });

  it("leaves no scope behind after a commit or a failure", async () => {
    // Ending the transaction early shows what the next user of this connection would inherit.
    const left = await database.withTenant(a.tenantId, async ({ tx }) => {
      await tx.execute(sql`commit`);
      const { rows } = await tx.execute(
        sql`select current_setting('app.tenant_id', true) as scope,
          (select count(*)::int from memberships) as visible`,
      );
      return rows[0];
    });
    expect(left).toEqual({ scope: "", visible: 0 });

    await expect(
      database.withTenant(a.tenantId, async () => {
        throw new Error("stop");
      }),
    ).rejects.toThrow("stop");
    expect(await seen(b.tenantId)).toEqual([b.tenantId]);
  });

  it("refuses an institute id that is not a UUID", async () => {
    await expect(seen("' or true --")).rejects.toThrow();
  });
});

it("one person can hold several roles, but not the same one twice", async () => {
  const add = (role: string) =>
    app.query(
      "insert into membership_roles (tenant_id, membership_id, role) values ($1, $2, $3)",
      [a.tenantId, a.membershipId, role],
    );
  await asInstitute(a.tenantId, async () => {
    await add("director");
    expect(await count(app, "membership_roles")).toBe(2);
    await expect(add("director")).rejects.toThrow(/duplicate key/);
  });
  await expect(asInstitute(a.tenantId, () => add("owner"))).rejects.toThrow(
    /role_check/,
  );
});

import { expect, it, vi } from "vitest";
import {
  migrateUp,
  readJournal,
  resetDatabase,
  rollbackLast,
} from "../../scripts/lib/migrations";
import { getDatabase } from "@/db";
import { today } from "@/lib/today";
import { listTaughtBatches } from "@/modules/batches";
import { approveAndShare } from "@/modules/evaluations/feedback";
import { listOwnFeedback } from "@/modules/evaluations/student";
import { createDatabase } from "@/db/database";
import { confirmTwoFactor, startTwoFactor } from "@/modules/identity/account";
import { getAuth } from "@/modules/identity/auth";
import { createFirstDirector } from "@/modules/identity/director-scripts";
import { redeemLink } from "@/modules/identity/links";
import { signIn } from "@/modules/identity/sign-in";
import { editPerson, readPerson } from "@/modules/people";
import { totpFrom } from "../totp";
import {
  accessWith,
  ADULT,
  cookieFor,
  from,
  joinAs,
  newEmail,
  PASSWORD,
  tokenOf,
} from "./logins";
import { createClass, WORDS } from "./class";
import { connect, ownerUrl } from "./world";

// These rebuild the database. Stopped halfway, they would leave it without tables for the next files.
vi.setConfig({ testTimeout: 60_000 });

const TENANT = "00000000-0000-4000-8000-000000000999";

/** Tables, columns, constraints, indexes, policies, security flags, grants, triggers and functions. */
async function snapshot() {
  const client = await connect(ownerUrl());
  try {
    const { rows } = await client.query<{ item: string }>(`
      select format('column %s.%s %s %s %s', table_name, column_name, data_type, is_nullable, column_default) as item
        from information_schema.columns where table_schema = 'public'
      union all select format('constraint %s %s', conname, pg_get_constraintdef(oid))
        from pg_constraint where connamespace = 'public'::regnamespace
      union all select indexdef from pg_indexes where schemaname = 'public'
      union all select format('policy %s %s %s %s', tablename, policyname, qual, with_check)
        from pg_policies where schemaname = 'public'
      union all select format('table %s %s %s %s', relname, relrowsecurity, relforcerowsecurity, relacl)
        from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'
      union all select format('column grant %s.%s %s', attrelid::regclass, attname, attacl)
        from pg_attribute where attacl is not null and attrelid in
          (select oid from pg_class where relnamespace = 'public'::regnamespace)
      union all select pg_get_triggerdef(t.oid) from pg_trigger t where not tgisinternal
      union all select format('function %s', proname)
        from pg_proc where pronamespace = 'public'::regnamespace
      order by 1`);
    return rows.map((row) => row.item);
  } finally {
    await client.end();
  }
}

it("every migration can be undone and applied again, ending the same", async () => {
  // Undoing refuses to drop people who have no login, so this starts empty.
  await resetDatabase(ownerUrl());
  const before = await snapshot();
  expect(before.length).toBeGreaterThan(0);

  const undone: (string | null)[] = [];
  while (undone.length < readJournal().length)
    undone.push(await rollbackLast(ownerUrl()));
  expect(undone).toEqual(
    readJournal()
      .map((entry) => entry.tag)
      .reverse(),
  );
  expect(await rollbackLast(ownerUrl())).toBeNull();
  expect(await snapshot()).toEqual([]);

  await migrateUp(ownerUrl());
  expect(await snapshot()).toEqual(before);
});

it("people who were there before sign-in keep their name and email", async () => {
  await resetDatabase(ownerUrl());
  while ((await rollbackLast(ownerUrl())) !== "0002_identity");
  const client = await connect(ownerUrl());
  try {
    await client.query(`
      select set_config('app.tenant_id', '${TENANT}', false);
      insert into tenants (id, slug, name) values ('${TENANT}', 'old', 'Old');
      insert into users (id, name, email) values ('${TENANT}', 'Old Person', 'Old@example.com');
      insert into memberships (tenant_id, user_id) values ('${TENANT}', '${TENANT}')`);
    await migrateUp(ownerUrl());
    const { rows } = await client.query("select name, email from memberships");
    expect(rows).toEqual([{ name: "Old Person", email: "old@example.com" }]);
  } finally {
    await client.end();
  }
});

it("Phase 1 records go through the Phase 2 migrations unchanged, up, down with notes in them, and up again", async () => {
  await resetDatabase(ownerUrl());
  const tenantId = process.env.INSTITUTE_ID!;
  const owner = createDatabase(ownerUrl(), 1);
  await createFirstDirector(owner, tenantId, {
    name: "Sample Director",
    email: newEmail(),
    instituteName: "Sample institute",
  });
  await owner.close();
  const group = await createClass(tenantId);
  await joinAs(group.director, ["student"]);

  const client = await connect(ownerUrl());
  await client.query("select set_config('app.tenant_id', $1, false)", [
    tenantId,
  ]);
  /** Every row of every table there is, except entries the log has gained since. */
  async function rows(logUntil = new Date()) {
    const { rows: tables } = await client.query<{ name: string }>(
      "select tablename as name from pg_tables where schemaname = 'public' order by 1",
    );
    const all: Record<string, unknown[]> = {};
    for (const { name } of tables) {
      const found = await client.query<{ row: unknown }>(
        `select to_jsonb(t) as row from "${name}" t ${name === "audit_logs" ? "where created_at <= $1" : ""} order by to_jsonb(t)::text`,
        name === "audit_logs" ? [logUntil] : [],
      );
      all[name] = found.rows.map(({ row }) => row);
    }
    return all;
  }
  const toPhase1 = async () => {
    while ((await rollbackLast(ownerUrl())) !== "0010_activities");
  };
  try {
    await toPhase1();
    const at = new Date();
    const phase1 = await rows(at);
    for (const table of [
      "memberships",
      "users",
      "student_profiles",
      "batches",
      "batch_enrollments",
      "teacher_assignments",
      "audit_logs",
    ])
      expect(phase1[table]!.length, table).toBeGreaterThan(0);
    expect(phase1).not.toHaveProperty("activities");

    await migrateUp(ownerUrl());
    expect(await rows(at)).toMatchObject(phase1);
    // The batch from Phase 1 is used for the whole loop.
    expect(await listTaughtBatches(group.teacher)).toMatchObject([
      { name: "Morning Batch", students: [{}, {}, {}] },
    ]);
    const share = async () => {
      const id = await group.note(await group.start(), "Asha Sample");
      await approveAndShare(group.teacher, id, {
        ...WORDS,
        reason: "",
        basedOn: null,
        seen: 0,
      });
      expect(await listOwnFeedback(group.students[0]!)).toMatchObject([
        { ...WORDS, heldOn: today() },
      ]);
    };
    await share();

    await toPhase1();
    expect(await rows(at)).toEqual(phase1);
    await migrateUp(ownerUrl());
    await share();
  } finally {
    await client.end();
  }
});

it("accounts from Part C keep working after the Part D migrations; only a student's age is asked for", async () => {
  await resetDatabase(ownerUrl());
  const tenantId = process.env.INSTITUTE_ID!;
  const owner = createDatabase(ownerUrl(), 1);
  const email = newEmail();
  const invited = await createFirstDirector(owner, tenantId, {
    name: "Sample Director",
    email,
    instituteName: "Sample institute",
  });
  await owner.close();
  await redeemLink("invitation", tokenOf(invited), PASSWORD, from());
  const first = await cookieFor(email);
  const start = await startTwoFactor(
    (await accessWith(first))!,
    PASSWORD,
    from(first),
  );
  if (!start.ok) throw new Error(start.why);
  await confirmTwoFactor(
    (await accessWith(first))!,
    totpFrom(start.uri),
    from(first),
  );
  const enter = async () => {
    const pending = from(await cookieFor(email));
    const code = totpFrom(start.uri);
    const { headers } = await getAuth().api.verifyTOTP({
      body: { code },
      headers: pending,
      returnHeaders: true,
    });
    return accessWith(headers.getSetCookie().join("; "));
  };
  const director = (await enter())!;
  const teacher = await joinAs(director, ["teacher"]);
  const student = await joinAs(director, ["student"]);
  const cookies = [
    await cookieFor(teacher.email),
    await cookieFor(student.email),
  ];

  // Back to exactly the tables of Part C, with these people in them, and forward again.
  while ((await rollbackLast(ownerUrl())) !== "0004_batches");
  await migrateUp(ownerUrl());

  expect((await enter())?.permissions.has("people.read")).toBe(true);
  // The teacher does not even have to sign in again.
  expect((await accessWith(cookies[0]!))?.roles).toEqual(["teacher"]);
  // The student had no date of birth in Part C: login and password stay, but they wait.
  expect(await accessWith(cookies[1]!)).toBeNull();
  const signInStudent = () =>
    signIn({ email: student.email, password: PASSWORD }, from());
  expect(await signInStudent()).toBe("not_ready");
  const { name, status, needs } = await readPerson(director, student.id);
  expect([status, needs]).toEqual(["active", "birth_date"]);
  await editPerson(director, student.id, {
    name,
    email: student.email,
    roles: ["student"],
    ...ADULT,
  });
  expect(await signInStudent()).toBe("signed_in");
  await getDatabase().close();
});

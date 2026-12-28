import { randomUUID } from "node:crypto";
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
import { mockProvider } from "@/modules/ai/mock";
import { changeStep, readOwnGrowth } from "@/modules/growth";
import { createTask, openTask } from "@/modules/practice";
import {
  askPracticeFeedback,
  previewPracticeForAi,
} from "@/modules/practice-ai";
import { handInPractice, readOwnTask } from "@/modules/practice/student";
import { closeNow } from "@/modules/quizzes";
import { startQuiz } from "@/modules/quizzes/student";
import { createResource } from "@/modules/resources";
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
import { fillBank, publishedQuiz } from "./quiz-class";
import { connect, ownerUrl } from "./world";

// These rebuild the database. Stopped halfway, they would leave it without tables for the next files.
vi.setConfig({ testTimeout: 60_000 });

const MOCK = {
  provider: mockProvider,
  inputPrice: 1,
  outputPrice: 1,
  monthlyBudget: 1_000_000_000,
  under18: false,
};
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

type Client = Awaited<ReturnType<typeof connect>>;

/** Every row of every table there is, except entries the log has gained since. */
const rowsOf = (client: Client) =>
  async function rows(logUntil: Date) {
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
  };

/** An institute with its first Director, and a client that sees all of it. */
async function newInstitute() {
  const tenantId = process.env.INSTITUTE_ID!;
  const owner = createDatabase(ownerUrl(), 1);
  await createFirstDirector(owner, tenantId, {
    name: "Sample Director",
    email: newEmail(),
    instituteName: "Sample institute",
  });
  await owner.close();
  const client = await connect(ownerUrl());
  await client.query("select set_config('app.tenant_id', $1, false)", [
    tenantId,
  ]);
  return { tenantId, client };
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
  const { tenantId, client } = await newInstitute();
  const group = await createClass(tenantId);
  await joinAs(group.director, ["student"]);

  const rows = rowsOf(client);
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

it("Phase 1 and 2 records go through the Phase 3 and 4 migrations unchanged, up, down with quizzes and practice in them, and up again", async () => {
  await resetDatabase(ownerUrl());
  const { tenantId, client } = await newInstitute();
  const group = await createClass(tenantId);
  const asha = group.students[0]!;
  const rows = rowsOf(client);
  const toPhase2 = async () => {
    while ((await rollbackLast(ownerUrl())) !== "0017_learning_resources");
  };
  try {
    // A note, a mark, shared feedback, and what an AI draft of it cost.
    const id = await group.note(
      await group.start(),
      "Asha Sample",
      undefined,
      7,
    );
    await approveAndShare(group.teacher, id, {
      ...WORDS,
      reason: "",
      basedOn: null,
      seen: 0,
    });
    await client.query(
      `insert into ai_usage (tenant_id, evaluation_id, requested_by_membership_id, model, prompt_version, status, reserved_cost, cost)
       values ($1, $2, $3, 'sample', 'sample', 'done', 5, 4)`,
      [tenantId, id, group.teacher.membershipId],
    );
    await toPhase2();
    const at = new Date();
    const phase2 = await rows(at);
    for (const table of [
      "memberships",
      "batch_enrollments",
      "activities",
      "evaluation_notes",
      "feedback_versions",
      "feedback_shares",
      "ai_usage",
      "audit_logs",
    ])
      expect(phase2[table]!.length, table).toBeGreaterThan(0);
    expect(phase2).not.toHaveProperty("quizzes");

    const useIt = async () => {
      expect(await listOwnFeedback(asha)).toMatchObject([WORDS]);
      const resource = await createResource(group.teacher, group.batchId, {
        title: "Lesson",
        level: "",
        description: "Could I have a pen?",
      });
      const courseId = await fillBank(group);
      const quiz = await publishedQuiz(group);
      await startQuiz(asha, quiz.id);
      await closeNow(group.teacher, quiz.id);
      const task = await createTask(group.teacher, courseId, {
        kind: "speaking",
        title: "Ask",
        topic: "Polite requests",
        seconds: "60",
        items: [
          {
            id: null,
            prompt: "Ask for a pen.",
            choices: [],
            correct: null,
            accepted: "",
            example: "Could I have a pen?",
            explanation: "",
          },
        ],
      });
      await openTask(group.teacher, task, true);
      const { rev, items } = await readOwnTask(asha, task);
      const attemptId = randomUUID();
      await handInPractice(asha, task, {
        attemptId,
        rev,
        answers: { [items[0]!.id]: "Could you give me a pen?" },
      });
      await askPracticeFeedback(
        asha,
        attemptId,
        (await previewPracticeForAi(asha, attemptId, MOCK)).text,
        MOCK,
      );
      // The other new purpose that a request to the AI can have.
      await client.query(
        `insert into ai_usage (tenant_id, resource_id, requested_by_membership_id, model, prompt_version, reserved_cost)
         values ($1, $2, $3, 'sample', 'sample', 5)`,
        [tenantId, resource, group.teacher.membershipId],
      );
      const { steps, timeline } = await readOwnGrowth(asha);
      expect(timeline.map((entry) => entry.source).sort()).toEqual([
        "ai",
        "feedback",
        "practice",
        "quiz",
      ]);
      await changeStep(group.teacher, asha.membershipId, steps[0]!.key, {
        change: "removed",
      });
    };
    await migrateUp(ownerUrl());
    expect(await rows(at)).toMatchObject(phase2);
    await useIt();

    await toPhase2();
    expect(await rows(at)).toEqual(phase2);
    await migrateUp(ownerUrl());
    await useIt();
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

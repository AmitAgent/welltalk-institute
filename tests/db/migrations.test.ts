import { expect, it } from "vitest";
import {
  migrateUp,
  readJournal,
  resetDatabase,
  rollbackLast,
} from "../../scripts/lib/migrations";
import { connect, ownerUrl } from "./world";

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

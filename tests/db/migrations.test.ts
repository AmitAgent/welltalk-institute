import { expect, it } from "vitest";
import {
  migrateUp,
  readJournal,
  rollbackLast,
} from "../../scripts/lib/migrations";
import { connect, ownerUrl } from "./world";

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

import { Client, escapeIdentifier } from "pg";
import { assertConnectedToDisposable, DEMO_DATABASE } from "../lib/guard";

const RealDate = Date;
let ahead = 0;
/** `new Date()` and `Date.now()` of this one process, moved by `ahead`. Any other date stays what it says. */
class DemoDate extends RealDate {
  constructor(...parts: unknown[]) {
    if (parts.length === 0) super(RealDate.now() + ahead);
    else super(...(parts as [number]));
  }
  static override now() {
    return RealDate.now() + ahead;
  }
  static override [Symbol.hasInstance](value: unknown) {
    return value instanceof RealDate;
  }
}

/**
 * Lets the services write as if it were an earlier day. Every row is written once, with its time, so notes, marks,
 * shares and the activity log keep the protection that forbids changing them.
 */
export async function demoClock(ownerUrl: string) {
  const owner = new Client({ connectionString: ownerUrl });
  await owner.connect();
  await assertConnectedToDisposable(owner, [DEMO_DATABASE]);
  const { rows: columns } = await owner.query<{ t: string; c: string }>(
    `select table_name as t, column_name as c from information_schema.columns
      where table_schema = 'public' and column_default = 'now()'`,
  );
  const defaults = (value: string) =>
    columns
      .map(
        ({ t, c }) =>
          `alter table ${escapeIdentifier(t)} alter column ${escapeIdentifier(c)} set default ${value};`,
      )
      .join("\n");
  await owner.query(`
    create schema demo;
    create table demo.clock (ahead interval not null);
    insert into demo.clock values ('0');
    create function demo.now() returns timestamptz language sql stable security definer set search_path = ''
      as 'select pg_catalog.now() + ahead from demo.clock';
    grant usage on schema demo to welltalk_app;
    ${defaults("demo.now()")}`);
  globalThis.Date = DemoDate as unknown as DateConstructor;
  const set = async (ms: number) => {
    ahead = ms;
    await owner.query(
      "update demo.clock set ahead = make_interval(secs => $1)",
      [ms / 1000],
    );
  };
  return {
    /** Runs `work` as if it began at this moment. */
    async at<T>(moment: Date, work: () => Promise<T>): Promise<T> {
      await set(moment.getTime() - RealDate.now());
      try {
        return await work();
      } finally {
        await set(0);
      }
    },
    /** Everything as it was: nothing of the clock stays in the database. */
    async stop() {
      globalThis.Date = RealDate;
      await owner.query(`${defaults("now()")} drop schema demo cascade;`);
      await owner.end();
    },
  };
}

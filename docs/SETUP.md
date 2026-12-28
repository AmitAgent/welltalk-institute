# Setup

You need Node 22 (22.12 or newer), npm and Docker. Port 5434 must be free.

## First run

```bash
npm ci
npm run env:create     # writes .env with random local passwords
npm run db:up          # starts PostgreSQL 16 on 127.0.0.1:5434
npm run db:migrate
npm run db:seed        # sample institutes A and B, safe to repeat
npm run director:create -- --name "Sample Director" --email director@example.com --institute "Sample institute"
npm run dev
```

After pulling new work, run `npm ci`, `npm run env:create` (adds only missing settings, changes none) and `npm run db:migrate`.

To show WellTalk with a sample institute, use `npm run demo:up` and `npm run demo:start` (port 3100, its own database). See `docs/DEMO.md`.

Open http://localhost:3000. The component page is http://localhost:3000/dev/components. It exists only under `npm run dev`; a build answers 404. http://localhost:3000/api/health should show `{"status":"ok"}`.

## Checks

```bash
npm run format:check
npm run lint
npm run typecheck
npm test                             # unit tests
npm run test:db                      # needs db:up; rebuilds welltalk_test
npm run build
npx playwright install chromium      # once
npm run test:e2e                     # needs db:up and a fresh build; stop npm run dev first
```

```bash
npm run backup:prove                 # needs db:up and data in welltalk_test; a real backup and restore
npm run container:prove              # builds and starts the production setup, checks it, removes it
```

Only one `next dev` can run in a folder, so stop yours before the browser tests.

## Sign-in

`npm run director:create` prints an invitation link. There is no default password: the Director chooses one there, then sets up two-factor with an authenticator app. Running the command again gives a new link, until that Director has signed in once. After that, Directors add everyone else under People.

Try all three roles at once with a normal window and two private windows from different browsers, because one browser keeps one sign-in.

**A Director who is locked out** needs someone with access to the server's settings:

```bash
npm run director:recover -- --email director@example.com --two-factor   # lost phone and backup codes
npm run director:recover -- --email director@example.com --password     # forgotten password, prints a link
```

Both sign the Director out everywhere and are written to the audit log. Before running either, make sure it is really that person who is asking.

The seed's institutes A and B are only for checking that institutes stay apart. Nobody can sign in to them.

## Import a student list

People, then Import students. The first line holds the headings: `Name`, `Email`, `Phone`, `Date of birth`, `Parent name`, `Parent phone`. The last three may be missing. Dates are day first (`25/03/2010`) or `2010-03-25`. Try it with made-up people only: this repository and its pictures are public.

## AI drafts of feedback

AI is off until `AI_TEXT_PROVIDER` is set in `.env`. Everything works without it.

- **To try it without a provider:** set `AI_TEXT_PROVIDER=mock` and start the app again. The mock only sorts the parts of the note, and always adds one invented point, so you can see it being removed. It refuses to start when `APP_URL` is not this machine.
- **With a real provider:** set `AI_TEXT_PROVIDER=openai_compatible` and the six settings under it in `.env.example`. Any service with an OpenAI-compatible "chat completions" address works. The app does not start when one is missing.
- `AI_MONTHLY_BUDGET` is for one calendar month, in the same currency as the two prices, which are for a million tokens. The highest possible cost is taken from the budget before each request and replaced by the real cost afterwards. When the provider does not say what it used, the highest cost stays.
- Before a real key is used, read the provider's rules on storing and training with what it receives, and answer the open questions in `docs/DECISIONS.md`.

`npm run ai:check` says what a check with the invented sample notes in `scripts/lib/ai-samples.ts` would cost at most. `npm run ai:check -- --yes` sends them, prints every answer and marks the ones that need a look. **It costs money and does not count in the monthly budget.** It uses no database and no real note.

## Design

- Colours, sizes and spacing live in `src/styles/tokens.css`, and nowhere else. A test compares them with `docs/DESIGN.md` and fails on a raw colour in any other file.
- Components are in `src/components/ui`, the app shell in `src/components/shell`.
- `npm run screenshots` saves pictures in `docs/screenshots/phase-1-part-b`. It needs `npm run dev`. `npm run screenshots:app` runs the browser tests for material, quizzes, practice, growth and the whole story, and saves the real screens in `docs/screenshots/phase-3`.
- This repository is public. Both commands cover everything marked `data-secret`, and stop if they see a link, key, code or typed password that is not marked. Mark any new one in its component.

## Database

Three local databases: `welltalk_dev` for you, `welltalk_test` for database tests, `welltalk_e2e` for browser tests.

| Role | Used by | Can |
| --- | --- | --- |
| `welltalk_app` | the app and the tests | read and write rows allowed by grants and row-level security |
| `welltalk_owner` | migrations, seed, reset | change tables; row-level security still applies |

The app will not start if `DATABASE_URL` uses an owner or superuser.

### Change the schema

1. Edit `src/db/schema.ts`, then `npm run db:generate -- --name=what_changed`.
2. For a new table, run `npx drizzle-kit generate --custom --name=what_changed_access` and add `FORCE ROW LEVEL SECURITY` and the grants, as in `drizzle/0001_access_rules.sql`.
3. Write the undo for each migration in `drizzle/down/`, with the same file name.
4. Run `npm run db:migrate` and `npm run test:db`.

Never edit a migration that has been merged.

### Undo and start again

- `npm run db:rollback` undoes the newest migration.
- `npm run db:reset` deletes everything in `welltalk_dev` and migrates again.

Both refuse unless the address is this machine on port 5434 **and** the database is one of the three above.

## Environment settings

Names are in `.env.example`. A deployed app needs `DATABASE_URL` (with the `welltalk_app` role), `AUTH_SECRET`, `APP_URL` and `INSTITUTE_ID`. Give the owner's address only to migrations and the two Director scripts.

- Keep `AUTH_SECRET` safe and backed up. A new one signs everyone out and makes every two-factor setup unreadable.
- `TIME_ZONE` decides which day it is, for ages and batch dates. It is `Asia/Kolkata` when left out.
- The settings that start with `AI_` are optional. See "AI drafts of feedback".
- Set `CLIENT_IP_HEADER` only when our own proxy always overwrites that header. Otherwise a visitor could write it and avoid the limit.

## Problems

- **"Password authentication failed":** `.env` was made again after the database. If you need nothing from the local databases, `docker compose down -v` deletes all three; then repeat the first run from `db:up`.
- **"Run npm run env:create first":** `.env` is missing.

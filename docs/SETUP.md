# Setup

You need Node 22 (22.12 or newer), npm and Docker. Port 5434 must be free.

## First run

```bash
npm ci
npm run env:create     # writes .env with random local passwords
npm run db:up          # starts PostgreSQL 16 on 127.0.0.1:5434
npm run db:migrate
npm run db:seed        # sample institutes A and B, safe to repeat
npm run dev
```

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

## Design

- Colours, sizes and spacing live in `src/styles/tokens.css`, and nowhere else. A test compares them with `docs/DESIGN.md` and fails on a raw colour in any other file.
- Components are in `src/components/ui`, the app shell in `src/components/shell`.
- `npm run screenshots` saves pictures in `docs/screenshots/phase-1-part-b`. It needs `npm run dev`.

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

Names are in `.env.example`. A deployed app needs only `DATABASE_URL`, with the `welltalk_app` role. Give the owner's address only to the migration step.

## Problems

- **"Password authentication failed":** `.env` was made again after the database. If you need nothing from the local databases, `docker compose down -v` deletes all three; then repeat the first run from `db:up`.
- **"Run npm run env:create first":** `.env` is missing.

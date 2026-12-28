# Status

Update after every part. Newest first.

| Item | Value |
| --- | --- |
| Current phase | Phase 1, Part A built, waiting for review |
| Next step | Review and merge the Part A pull request, then Part B: design system |
| Working today | App shell page, health check, database with institute isolation, audit log, migrations with rollback, CI. No sign-in and no product screens yet |
| Deployed | No |
| Real data | None, sample data only |

## Known limits after Part A

- The start page is plain text. The WellTalk look comes in Part B.
- No screen or service uses `writeAudit` yet. It is tested directly; the first real use is in Part C.
- Permission tests (allowed role, wrong role, another batch, another student) start in Part C, when roles are checked. Institute isolation is tested now.
- Nothing finds the institute of a request yet. The app role cannot look up `tenants` without a scope, so Part C must add that step.
- `users` has no grant for the app role until sign-in in Part C.
- Rollback runs on local databases only. Phase 2 Part E decides how a deployed database is rolled back.
- `npm audit` lists 4 moderate findings, all one old esbuild inside drizzle-kit, a development tool. The issue concerns esbuild's development server, which we do not run.

## Log

- 28 December 2026: Phase 1 Part A built. D1 decided: write new.
- 28 December 2026: audit finished, phases and design direction written. No product code.

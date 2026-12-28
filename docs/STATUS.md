# Status

Update after every part. Newest first.

| Item | Value |
| --- | --- |
| Current phase | Phase 1, Part B built, waiting for review |
| Next step | Review and merge the Part B pull request, then Part C: sign-in and permissions |
| Working today | Foundation from Part A. Design tokens, app-served fonts, all Part B components, app shell with side menu and bottom bar, local component page. No sign-in and no product screens yet |
| Deployed | No |
| Real data | None, sample data only |

## Known limits after Part B

- No role has a real menu yet, because no role page exists. Menus are added with their pages in Parts C and D; the type check refuses a menu item for a page that does not exist. The menus on the component page are samples.
- One person can hold several roles. How they switch between homes is decided in Part C.
- The logo file is only 242 x 130 px and has a white background. It looks slightly soft on sharp screens. An SVG from the institute would fix it.
- Automated checks cover keyboard, contrast, names and roles in Chromium. Nobody has tried it yet with a screen reader or on a real phone.

## Known limits after Part A

- No screen or service uses `writeAudit` yet. It is tested directly; the first real use is in Part C.
- Permission tests (allowed role, wrong role, another batch, another student) start in Part C, when roles are checked. Institute isolation is tested now.
- Nothing finds the institute of a request yet. The app role cannot look up `tenants` without a scope, so Part C must add that step.
- `users` has no grant for the app role until sign-in in Part C.
- Rollback runs on local databases only. Phase 2 Part E decides how a deployed database is rolled back.
- `npm audit` lists 4 moderate findings, all one old esbuild inside drizzle-kit, a development tool. The issue concerns esbuild's development server, which we do not run.

## Log

- 28 December 2026: Phase 1 Part B built. Sharing parts with Institute OS will be reviewed after the pilot.
- 28 December 2026: Phase 1 Part A built. D1 decided: write new.
- 28 December 2026: audit finished, phases and design direction written. No product code.

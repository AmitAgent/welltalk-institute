# Status

Update after every part. Newest first.

| Item | Value |
| --- | --- |
| Current phase | Phase 1, Part C built, waiting for review |
| Next step | Review and merge the Part C pull request, then Part D: people and batches |
| Working today | Parts A and B, plus: first Director by script, invitations, set password, sign in and out, two-factor for Directors, reset links, account page, People (add, invite, reset, remove and restore access), three role homes, permissions checked in services, audit entries |
| Deployed | No |
| Real data | None, sample data only |

## Known limits after Part C

- **The teacher and student homes are nearly empty.** They prove sign-in and permissions. Batches come in Part D, activities and feedback in Phase 2.
- **No email is sent.** The Director copies invitation and reset links and sends them by hand. "Forgot password" says so.
- Teacher scope (only their batches) cannot be built before batches exist: Part D. Today a teacher and a student can read only their own account.
- Roles are chosen when a person is added. Changing roles, name or email later is not built; it belongs to Part D.
- The audit log is written, but there is no screen to read it.
- Anyone who knows a person's email can block that person's sign-in for 15 minutes by typing five wrong passwords. That is the price of a strict limit per account. A Director's reset link clears it.
- The limit per Wi-Fi address works only when `CLIENT_IP_HEADER` names a header set by our own proxy. Until then all visitors share one larger limit. Set it in Phase 2 Part E.
- Two-factor was tested with our own code generator that follows the standard, not yet with a real authenticator app on a phone. Browser tests run in Chromium only.

## Known limits after Part B

- The menus on the component page are samples. Real menus hold only pages that exist, and the type check enforces it.
- The logo file is only 242 x 130 px and has a white background. It looks slightly soft on sharp screens. An SVG from the institute would fix it.
- Automated checks cover keyboard, contrast, names and roles in Chromium. Nobody has tried it yet with a screen reader or on a real phone.

## Known limits after Part A

- Rollback runs on local databases only. Phase 2 Part E decides how a deployed database is rolled back.
- `npm audit` lists 4 moderate findings, all one old esbuild inside drizzle-kit, a development tool. The issue concerns esbuild's development server, which we do not run.

## Log

- 28 December 2026: Phase 1 Part C built.
- 28 December 2026: Phase 1 Part B built. Sharing parts with Institute OS will be reviewed after the pilot.
- 28 December 2026: Phase 1 Part A built. D1 decided: write new.
- 28 December 2026: audit finished, phases and design direction written. No product code.

# Status

Update after every part. Newest first.

| Item | Value |
| --- | --- |
| Current phase | Phase 2, Parts A to D, on the branch `phase-2/feedback-loop`. Phase 1 is finished |
| Next step | The first step below that is not done |
| Working today | Sign-in, two-factor and links from Part C, plus: courses and batches, teachers with dates, students in several batches, moves with history, editing people, student details, consent record for under-18s, import from CSV or pasted rows, three role homes with real data, activity log, new backup codes |
| Deployed | No |
| Real data | None, sample data only |

Phase 1 Part D is merged. The product owner is still testing it by hand.

## Phase 2 progress

The whole of Parts A to D is built on one branch and one pull request, agreed for this time only.

- [x] Step 0: documents
- [x] Step 1: speaking activities (Part A)
- [x] Step 2: notes, marks and manual feedback (Part B)
- [x] Step 3: AI feedback draft (Part C)
- [ ] Step 4: student view, history and Director progress (Part D)
- [ ] Closing checks: the whole workflow with AI off and with the mock, broken protections, migrations, pictures, "done when" list

## Known limits after Part D

- **The consent wording is a placeholder, not legal text**, and how consent must be verified is open (decision D3). `docs/GO-LIVE.md` blocks real students until both are settled.
- A student from Part C has no date of birth. Their login and password are kept, but they cannot sign in until the Director adds it, and records consent if they are under 18.
- Imported students are not invited automatically. The Director makes and shares each link by hand, because no email is sent.
- A move between batches always happens today. Dates can be corrected afterwards.
- People is one long list, without search. It is fine for a pilot and slow to read for hundreds.
- Pages have no loading picture of their own: the old page stays until the new one is ready. A loading page would make Next.js answer 200 instead of 404 for a record someone may not see.
- Names in the activity log are the names people have today, because the log itself holds only ids.
- Teacher and student homes show batches only. Activities, notes and feedback come in Phase 2, and the pages say so.

## Known limits after Part C

- **No email is sent.** The Director copies invitation and reset links and sends them by hand. "Forgot password" says so.
- Anyone who knows a person's email can block that person's sign-in for 15 minutes by typing five wrong passwords. That is the price of a strict limit per account. A Director's reset link clears it.
- The limit per Wi-Fi address works only when `CLIENT_IP_HEADER` names a header set by our own proxy. Until then all visitors share one larger limit. See `docs/GO-LIVE.md`.
- The product owner tested two-factor by hand with a real authenticator app. Browser tests run in Chromium only.

## Known limits after Part B

- The menus on the component page are samples. Real menus hold only pages that exist, and the type check enforces it.
- Automated checks cover keyboard, contrast, names and roles in Chromium. Nobody has tried it yet with a screen reader or on a real phone.

## Known limits after Part A

- Rollback runs on local databases only. Phase 2 Part E decides how a deployed database is rolled back.
- `npm audit` lists 4 moderate findings, all one old esbuild inside drizzle-kit, a development tool. The issue concerns esbuild's development server, which we do not run.

## Log

- 28 December 2026: Phase 1 finished and merged. Eight phases instead of seven: a Short Video and Story Editor is the new Phase 7.
- 28 December 2026: Phase 1 Part D built. D2 decided; D3 partly answered: some students are under 18.
- 28 December 2026: Phase 1 Part C built.
- 28 December 2026: Phase 1 Part B built. Sharing parts with Institute OS will be reviewed after the pilot.
- 28 December 2026: Phase 1 Part A built. D1 decided: write new.
- 28 December 2026: audit finished, phases and design direction written. No product code.

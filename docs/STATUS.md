# Status

Update after every part. Newest first.

| Item | Value |
| --- | --- |
| Current phase | Phase 2 is in pull request 6 (`phase-2/feedback-loop`). Phase 3 and parts of Phase 4 are being built on `phase-3/learning`. Phase 1 is finished |
| Next step | The product owner tests and reviews the pull request. Then Phase 2 Part E: deployment and pilot |
| Working today | Speaking activities, notes and marks that survive a lost connection, feedback by hand, AI drafts (off by default), student feedback, history, Director progress. From Phase 1: sign-in, two-factor and links from Part C, plus: courses and batches, teachers with dates, students in several batches, moves with history, editing people, student details, consent record for under-18s, import from CSV or pasted rows, three role homes with real data, activity log, new backup codes |
| Deployed | No |
| Real data | None, sample data only |

Phase 1 Part D is merged. The product owner is still testing it by hand.

## Phase 2 progress

The whole of Parts A to D is built on one branch and one pull request, agreed for this time only.

- [x] Step 0: documents
- [x] Step 1: speaking activities (Part A)
- [x] Step 2: notes, marks and manual feedback (Part B)
- [x] Step 3: AI feedback draft (Part C)
- [x] Step 4: student view, history and Director progress (Part D)
- [x] Closing checks: the whole workflow with AI off and with the mock, four protections broken on purpose, Phase 1 records through the migrations, pictures

| Phase 2 is done when | State |
| --- | --- |
| The eight-step workflow passes in Playwright at phone and desktop size | Yes, with AI off and with the mock AI |
| With AI switched off, a teacher still shares feedback | Yes |
| A group note never appears as a member's individual note | Yes, tested in the database and in the browser |
| One real teacher completes the loop alone | **No.** It needs a real teacher, and Part E for the pilot |

## Progress: second night, 29 December 2026

Rules for this work: Steps 1 and 2 on `phase-2/feedback-loop` (pull request 6), everything after that on `phase-3/learning`, made from it. Nothing is merged.

- [x] Step 1: exact text shown before the AI, wider name search, no AI for under-18s, unsent notes for at most 7 days
- [x] Step 2: container, backup and restore, headers and limits, GO-LIVE, HOSTING, PILOT
- [x] Step 3: learning resources: description or PDF, versions, approve, publish, export with Hindi, short-lived file addresses
- [x] Step 4: AI drafting of material: nine kinds of section, each item with its page and quote, one section at a time (mock only)
- [x] Step 5: quizzes: question bank, sets, time limit, saved answers, one try, marking, topics to explain again, questions asked in class
- [x] Step 6: practice without recordings: four kinds, given or chosen, retry and history, labelled AI feedback on written answers
- [x] Step 7: growth profile: one timeline by source, similar tasks compared, at most three next steps a teacher can change, numbers only for the Director
- [ ] Closing checks

## Known limits after Phase 2 Parts A to D

- **No real AI provider has been called.** All tests use a mock or a stand-in on the same machine. How good real wording is, is unknown until someone runs `npm run ai:check` with a key.
- The server proves that each quote is in the note. It cannot prove that the point says the same as its quote, so the teacher sees both side by side.
- Names are found in English and Hindi letters and with one small mistake. A nickname, a bigger mistake, a name shorter than three sounds in the other script, or someone outside the batch is not found. The teacher sees the exact text first and can hide words.
- The teacher sees "AI drafts are not available" for some students. The page never says why, but someone who knows the rule can guess.
- A note goes out by itself only while WellTalk is open in the browser. The page itself cannot be opened without a connection; one that is already open keeps working.
- Unsent notes are in the browser's own storage on that device, not encrypted, for at most 7 days. A name the teacher types in the note is stored with it. The browser can delete an old note only when WellTalk is opened again.
- Offline work and the note screen are tested in Chromium with a simulated lost connection, not on a real phone in a real classroom.
- Students get no message when feedback is shared. The teacher copies the link by hand.
- Nobody sees whether a student has read the feedback.
- "New feedback" is the activity whose feedback was shared last. It does not remember what was already read.
- The activity list and the student history have no search and no pages.
- Phase 2 Part E: the container, backup, restore, headers and documents are ready and tested on a developer's machine. Nothing is deployed, no pilot has run and no line of `docs/GO-LIVE.md` is signed. Copying backups to a second place, a monitor, and deleting old records are not built.

## Known limits after Phase 1 Part D

- **The consent wording is a placeholder, not legal text**, and how consent must be verified is open (decision D3). `docs/GO-LIVE.md` blocks real students until both are settled.
- A student from Part C has no date of birth. Their login and password are kept, but they cannot sign in until the Director adds it, and records consent if they are under 18.
- Imported students are not invited automatically. The Director makes and shares each link by hand, because no email is sent.
- A move between batches always happens today. Dates can be corrected afterwards.
- People is one long list, without search. It is fine for a pilot and slow to read for hundreds.
- Pages have no loading picture of their own: the old page stays until the new one is ready. A loading page would make Next.js answer 200 instead of 404 for a record someone may not see.
- Names in the activity log are the names people have today, because the log itself holds only ids.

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

- 28 December 2026: Phase 2 Parts A to D built on one branch, not merged.
- 28 December 2026: Phase 1 finished and merged. Eight phases instead of seven: a Short Video and Story Editor is the new Phase 7.
- 28 December 2026: Phase 1 Part D built. D2 decided; D3 partly answered: some students are under 18.
- 28 December 2026: Phase 1 Part C built.
- 28 December 2026: Phase 1 Part B built. Sharing parts with Institute OS will be reviewed after the pilot.
- 28 December 2026: Phase 1 Part A built. D1 decided: write new.
- 28 December 2026: audit finished, phases and design direction written. No product code.

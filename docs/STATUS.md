# Status

Update after every part. Newest first.

| Item | Value |
| --- | --- |
| Current phase | Phase 2 Parts A to D and the preparation of Part E are in draft pull request 6 (`phase-2/feedback-loop`). Phase 3 and parts of Phase 4 are in draft pull request 7 (`phase-3/learning`), which builds on it. Phase 1 is merged |
| Next step | The product owner tests pull requests 6 and 7 and the draft made from `phase-3/demo-ready`. **6 and 7 have faults that are corrected only there** (`docs/REVIEW-29-DECEMBER.md`), so the three belong together. Then the demo (`docs/DEMO.md`), the answers to `docs/QUESTIONS-FOR-WELLTALK.md`, and the rest of Phase 2 Part E |
| Built, not yet tested by the product owner | Lesson material from a PDF or description, quizzes, practice without recordings, growth profile (pull request 7). |
| Working today | Speaking activities, notes and marks that survive a lost connection, feedback by hand, AI drafts (off by default), student feedback, history, Director progress. From Phase 1: sign-in, two-factor and links from Part C, plus: courses and batches, teachers with dates, students in several batches, moves with history, editing people, student details, consent record for under-18s, import from CSV or pasted rows, three role homes with real data, activity log, new backup codes |
| Deployed | No |
| Real data | None, sample data only |

Phase 1 Part D is merged. The product owner is still testing it by hand.

## Progress: ready to be shown, 29 December 2026

Branch `phase-3/demo-ready`, made from `phase-3/learning`. Nothing is merged.

- [x] Step 1: Phases 2 and 3 checked again, eight faults corrected (`docs/REVIEW-29-DECEMBER.md`)
- [x] Step 2: the student's home says what to do now, and remembers which feedback was opened
- [x] Step 3: the Director's overview answers three questions, and each number opens the list behind it
- [x] Step 4: announcements for a batch or everyone, with versions and a last day
- [x] Step 5: `npm run demo:up` builds a sample institute in its own local database
- [x] Step 6: slow phones, lost connections, keyboard, large text, long names and Hindi
- [x] Step 7: `docs/DEMO.md` and `docs/QUESTIONS-FOR-WELLTALK.md`
- [x] Closing checks: three protections broken on purpose and caught, the new migrations back and forward on a copy with records of Phases 1 to 3, backup and container proved, pictures in `docs/screenshots/demo`

Measured on one laptop with the sample data, before and after Step 6:

| | Before | After |
| --- | --- | --- |
| Student home, time on the server | 33 ms, 48 database statements | 23 ms, 38 |
| Director's overview | 33 ms, 57 | 25 ms, 50 |
| Teacher's home | 22 ms, 33 | 18 ms, 33 |
| Requests when a home is opened again | 26 to 32 | 18 |

The first visit on a slow phone (1 Mbit/s, a processor 4 times slower) shows the page after about 1.1 seconds and has loaded everything after about 3. Nearly all of that is the framework and two fonts, about 280 KB, which the phone then keeps. That part did not get faster.

## Known limits after this work

- The slow phone is simulated in Chromium. No real phone was used.
- A form that got no answer asks the person to look whether it was saved. If they do not look and press again, a new activity, batch, course, material, quiz or practice can exist twice. Notes, shared feedback, handed-in answers and announcements cannot.
- The announcement and the feedback are not sent to anyone. People see them when they open WellTalk, or get a link that someone copies.
- The Hindi in `docs/QUESTIONS-FOR-WELLTALK.md` was not checked by a Hindi speaker.
- Going back past migration 0026 deletes announcements and what was opened. Everything older stays.
- In the demo the invitations and logins carry the day it was built, because links end on the database's own clock.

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
- [x] Closing checks: the whole story in the browser with AI off and with the mock, four protections broken on purpose, Phase 1 and 2 records through the new migrations and back, pictures in `docs/screenshots/phase-3`

| Phase 3 is done when | State |
| --- | --- |
| From PDF to approved material to a five-minute quiz to a list of topics to revisit, in one Playwright run | Yes, at phone, tablet and desktop size, with AI off and with the mock AI (`tests/e2e/story.spec.ts`) |
| No student can obtain an answer key early | Yes, as far as tests can show: not in a page, a refusal, a direct call of a service or anything the browser received. When the check is taken out, a test fails |

Phase 4 is **not** done. Built: Part B without recordings, and Part D without the portfolio. Not built: consent for recordings, storing them, "speak and record", speech to text (Parts A and C). They wait for decisions D3 and D5. The agreed order was a pilot before Phase 4; that was set aside for this work only, and the practice screens should be judged again after the pilot.

## Known limits after Phase 3 and the first parts of Phase 4

- **No real AI provider has been called.** Drafts of material and AI practice feedback were tested with a mock that only cuts up the text it gets. How useful real answers are is unknown.
- AI practice feedback is checked by a list of words: points about confidence, accent or effort, and scores, are removed. A model can say such a thing in words that are not on the list.
- A question that is used again in a later quiz may be known, because students see the answers when the first quiz has closed. The bank shows how often a question was used, and the least used come first.
- Students of one batch can tell each other the questions while a quiz is open. Different sets make that harder, not impossible.
- "Similar difficulty" is what the teacher wrote on each question. Nobody has measured it.
- A teacher marks each written answer by hand. AI does not suggest a mark and does not draft questions.
- The answers of a quiz cannot be corrected after it is published. Close it, correct the question in the bank and make a new quiz.
- A student without a connection can go on writing in an open quiz, but the clock does not stop, and answers that arrive too late do not count.
- The numbers 7 of 10, 60 days, 3 questions and 3 next steps are our choice, not an educational standard.
- A retry of the same practice shows known answers. The profile says so next to the comparison.
- PDFs are not scanned for viruses, and students can open a PDF that a teacher shares. Text in a scan is not read. Hindi read from a PDF can have letters in the wrong order.
- Uploaded files are in a folder on the server. Storage in the cloud is not built.
- The question bank, practice list and growth profile have no search.
- Students get no message about a new quiz or practice. It appears under "To do" on their home.
- Everything was tested in Chromium. No real phone, classroom Wi-Fi or screen reader was tried, and nobody but the developer has used these screens.

## Known limits after Phase 2 Parts A to D

- **No real AI provider has been called.** All tests use a mock or a stand-in on the same machine. How good real wording is, is unknown until someone runs `npm run ai:check` with a key.
- The server proves that each quote is in the note. It cannot prove that the point says the same as its quote, so the teacher sees both side by side.
- Names are found in English and Hindi letters and with one small mistake. A nickname, a bigger mistake, a name shorter than three sounds in the other script, or someone outside the batch is not found. The teacher sees the exact text first and can hide words.
- The teacher sees "AI drafts are not available" for some students. The page never says why, but someone who knows the rule can guess.
- A note goes out by itself only while WellTalk is open in the browser. The page itself cannot be opened without a connection; one that is already open keeps working.
- Unsent notes are in the browser's own storage on that device, not encrypted, for at most 7 days. A name the teacher types in the note is stored with it. The browser can delete an old note only when WellTalk is opened again.
- Offline work and the note screen are tested in Chromium with a simulated lost connection, not on a real phone in a real classroom.
- Students get no message when feedback is shared. The teacher copies the link by hand.
- Teachers do not see whether a student has read the feedback. The student's own home remembers it, so that it can leave "To do".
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

- 29 December 2026: Review of Phases 2 and 3, "To do", the Director's overview, announcements and the demo built on `phase-3/demo-ready`, not merged.
- 29 December 2026: Preparation of Phase 2 Part E, Phase 3, and parts of Phase 4 built on two branches, not merged.
- 28 December 2026: Phase 2 Parts A to D built on one branch, not merged.
- 28 December 2026: Phase 1 finished and merged. Eight phases instead of seven: a Short Video and Story Editor is the new Phase 7.
- 28 December 2026: Phase 1 Part D built. D2 decided; D3 partly answered: some students are under 18.
- 28 December 2026: Phase 1 Part C built.
- 28 December 2026: Phase 1 Part B built. Sharing parts with Institute OS will be reviewed after the pilot.
- 28 December 2026: Phase 1 Part A built. D1 decided: write new.
- 28 December 2026: audit finished, phases and design direction written. No product code.

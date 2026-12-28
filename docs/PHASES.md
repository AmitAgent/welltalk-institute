# WellTalk implementation phases

Eight large phases. Each one ends with a complete workflow that can be shown to WellTalk, not with scaffolding.

| Phase | Delivers | Demo at the end | Roadmap phase in VISION.md |
| --- | --- | --- | --- |
| 1 | Foundation, sign-in, people and batches | Director sets up a batch; three roles sign in to their own home | 0 and part of 1 |
| 2 | Teacher feedback loop, first deployment | Teacher notes a debate, approves feedback, student reads it on a phone | 1 |
| 3 | Learning material and quizzes | Teacher turns a lesson PDF into approved practice and a five-minute quiz | 2, first half |
| 4 | Practice Lab and growth profile | Student records an answer, gets labelled AI feedback, sees progress by source | 2, second half |
| 5 | Institute operations, enquiries, achievements, and media with consent | A website enquiry becomes an admitted student; an approved achievement is shown and withdrawn | 3, first half |
| 6 | Batch campaigns and publishing | Staff approve a finished video for a new batch and it is published with a confirmed link | 3, second half |
| 7 | Short Video and Story Editor | Staff turn a raw recording into an approved vertical short | 3, second half |
| 8 | Optimise and scale from real use | Reliability, cost and value report, with features kept or removed | 4 |

Order: 1, 2, 3, 4 in sequence. Phase 5 needs only Phase 2. Phase 6 needs only the public content consent work in Phase 5. Phase 7 needs Phase 6 and a finished pilot, and starts only if staff want to edit inside WellTalk. **Run the pilot after Phase 2 and before starting Phase 4**, so real teachers shape the practice features.

---

## Rules for every phase

1. **Start:** read the files listed in `CLAUDE.md`. Report what exists, gaps, data changes, screens, security points, test plan and any open question that blocks the phase. Wait for approval. Write no code before that.
2. **Work in parts.** Each phase has parts A, B, C and so on. One part is one branch and one pull request. Every part must work and pass its tests by itself.
3. **After each part:** update `docs/STATUS.md`, commit, open the pull request, stop and wait. The next part can then start in a fresh session.
4. **Open questions:** if an item in `docs/DECISIONS.md` blocks a part, ask. If it does not block, build it configurable and say so.
5. **Every screen** has loading, empty, error and slow-network states, works at 390 px, tablet and desktop, and works by keyboard.
6. **Every table and service** has tests for: allowed role, wrong role, another batch, another student, another institute.
7. **End of phase report:** workflows finished, files changed, migrations and how to apply them, environment variables, commands to run, real test output, screens to check, known limits, decisions WellTalk must confirm.

---

## Phase 1: Foundation, people and batches

**Goal:** a secure base with the real WellTalk look, where the Director can set up the institute.
**Read in VISION.md:** sections 3, 4, 7, 8, 11.
**Decided:** D1, write new. See `docs/DECISIONS.md`.

### Part A: project foundation
- Next.js app, strict TypeScript, lint, format, Vitest, Playwright, CI on every pull request.
- Local PostgreSQL with Docker Compose, Drizzle migrations with rollback files, environment checks at start.
- `tenant_id` plus row-level security, with a test that proves one institute cannot read another.
- Audit log and structured error logging without personal data.

### Part B: design system
- Tokens from `docs/DESIGN.md` in one CSS file. A test fails if a page uses a raw colour.
- Buttons, fields, select, dialog, tabs, person row, feedback panel, badge, toast, skeleton, empty and error states.
- App shell: side menu on desktop, bottom bar on phone. Different menu per role.
- One component page, available only in local development.

### Part C: sign-in and permissions
- Better Auth: invitation link, set password, sign in, reset, sign out, session expiry, rate limit. Two-factor for the Director.
- Roles: director, teacher, student. Permission keys in code, checked in services.
- Teacher scope: only batches they are assigned to. Student scope: only their own records.

### Part D: people and batches
- Tables: courses, batches, batch_enrollments, teacher_assignments, teacher_profiles, student_profiles.
- Director: create, edit, archive courses and batches; add students and teachers; move a student with history kept; paste or upload a student list with a check before saving.
- Student record asks only for name, contact and batch. Date of birth and guardian contact are optional, and follow decision D3.
- Three role homes showing real data, with useful empty states.

**Phase 1 is done when**
- A fresh clone runs by following `docs/SETUP.md`, and CI is green.
- Director creates a batch, adds a teacher and students, and all three sign in to different homes.
- A teacher cannot open another teacher's batch and a student cannot open another student, tested by changing the address and by calling the API.

---

## Phase 2: Teacher feedback loop

**Goal:** the heart of WellTalk. A real teacher finishes the whole loop on a phone without help.
**Read in VISION.md:** sections 2, 5.2, 7, 8, 10.
**Blocked until decided:** D2 (student sign-in), D4 (what students see).

### Part A: speaking activities
- Tables: activities, activity_groups, activity_participants, activity_criteria.
- Type is free text with suggestions, never a fixed list. Individual or group. One or more presenters. Took part or absent.
- Reuse an earlier activity as a starting point.
- Statuses: draft, ready, in progress, completed.

### Part B: notes, marks and manual feedback
- Tables: evaluations, evaluation_criteria, feedback_versions, feedback_shares.
- An evaluation belongs to one student **or** one group, enforced by the database.
- Phone screen: big note field, optional tags, optional mark, "Save and go to next student". Notes save automatically and survive a lost connection.
- Teacher writes feedback by hand, approves and shares. **The full loop must work here with no AI.**
- The database refuses to share an unapproved version or to change an original note.

### Part C: AI feedback draft
- One text-provider interface with an adapter chosen by environment setting, and a mock used in all tests.
- Monthly budget: reserve the worst-case cost before the call, record the real cost after. Timeouts and a clear message on failure.
- Structured output: did well, work on, next step. Each point in the first two must quote the part of the note it comes from. Points without a source are removed and shown to the teacher as removed.
- Do not send the student's name or contact to the provider.
- Teacher edits, approves, rejects or writes their own. Store model name and prompt version.
- At least 30 sample notes, including one-word notes, Hinglish and negative-only notes, as a repeatable quality check.

### Part D: student view and history
- Student home: one next step, new feedback, earlier feedback. Teacher feedback is clearly marked, with "Wording helped by AI" where true.
- Teacher: history by student and by activity, original note beside each version.
- Director: feedback progress by batch, things needing a decision, audit log.
- Copy a share link for WhatsApp by hand. The link opens only after sign-in.

### Part E: deployment and pilot
- One server or managed host, HTTPS, database backups, and one restore actually tested.
- `docs/GO-LIVE.md`: consent, ages, retention, access review, backup proof, who to call.
- Pilot measures from VISION.md section 10. Record the current manual time first. Do not invent targets.

**Phase 2 is done when**
- The eight-step workflow in VISION.md section 9, Phase 1 passes in Playwright at phone and desktop size.
- With AI switched off, a teacher still shares feedback.
- A group note never appears as a member's individual note.
- One real teacher completes the loop alone.

**Stop here for the pilot:** one teacher, one batch, four weeks, if the Director agrees.

---

## Phase 3: Learning material and quizzes

**Goal:** less preparation work, and a quick check at the start of class.
**Read in VISION.md:** section 5.1.
**Bring in:** pilot findings from `docs/PILOT.md`.

### Part A: resources
- Tables: learning_resources, resource_versions, resource_publications.
- Teacher describes a lesson or uploads a PDF. Read text on the server; say clearly when a PDF is a scan with no text.
- Approve, publish to a batch, unpublish. Keep source, author, version and date. Mobile view and PDF export.

### Part B: AI drafting of material
- Vocabulary, grammar, speaking prompts, role-play, debate, interview, storytelling, real-life scenarios.
- Every item points to its place in the source. Regenerate one section without losing the rest.
- Never says what was taught unless the teacher said it.

### Part C: quiz building
- Tables: quizzes, questions, quiz_variants, quiz_attempts, quiz_answers.
- MCQ, true/false, short answer, sentence correction, vocabulary in context, scenario.
- Question bank, duration, open and close time, varied sets with the same objectives and similar difficulty.
- Answer keys never leave the server before the quiz closes. Test this at the API.

### Part D: taking and reviewing
- Phone quiz with server time limit, saved answers, reconnect and one attempt rule.
- Objective questions marked automatically. Open answers go to the teacher.
- Results by student and by topic, showing what to explain again.
- Record of individual oral questioning before class, separate from quizzes.

**Phase 3 is done when** a teacher goes from PDF to approved material to a five-minute quiz to a list of topics to revisit, in one Playwright run, and no student can obtain an answer key early.

Not in this phase: tab-switch or cheating signals.

---

## Phase 4: Practice Lab and growth profile

**Goal:** students practise between classes, and progress is visible from real evidence.
**Read in VISION.md:** section 5.3 and 8.
**Blocked until decided:** D3 (ages and consent), D5 (recordings and how long they are kept).

### Part A: consent and recordings
- Tables: consent_records, media_assets, practice_tasks, practice_attempts.
- No recording without a current consent. Withdrawal stops new recordings and starts deletion.
- Private storage, short-lived links, size and length limits, automatic deletion by the retention rule, with a test.

### Part B: practice modes
- Start with four: speak and record, grammar and sentence building, vocabulary in context, speaking prompts with countdown.
- Teacher-assigned or student-chosen. Short sessions, retry, attempt history.
- Works on ordinary Android phones and explains microphone problems in plain words.

### Part C: AI practice feedback
- Fully separate module and tables from teacher evaluation.
- Speech to text on the server, then feedback on relevance, structure, grammar, vocabulary, length, pace and pauses.
- Always labelled as AI. Never judges confidence, personality or accent. No number unless it is measured, such as seconds or words per minute.
- If an answer cannot be read, say so. Never fill in a default score.

### Part D: growth profile and recommendations
- One timeline from teacher feedback, marks, quizzes and practice, each showing its source and date.
- Compare only similar tasks. No made-up percentages. "Not enough evidence yet" is a valid result.
- Suggest at most three next steps, each with its reason. Teacher can change or remove them, and teacher assignments come first.
- Student portfolio: private by default.

**Phase 4 is done when** feedback leads to an assigned practice, the student records it, receives labelled AI feedback and both appear separately on the profile; and deletion of recordings is proven.

---

## Phase 5: Institute operations, enquiries, achievements and media

**Goal:** WellTalk runs its daily work and handles new enquiries here.
**Read in VISION.md:** sections 5.3 (rankings), 5.4, 5.5.
**Blocked until decided:** D3 and D5 (consent, recordings and how long they are kept), D6 (approved course and fee information), D7 (who handles enquiries).

### Part A: daily operations
- Announcements to a batch or everyone (built early, on 29 December 2026), light attendance if WellTalk wants it, schedule view.
- Director overview built only from reliable data, each figure linking to its records. Built early, on 29 December 2026. There is no AI assistant for the Director or office staff.
- Optional admissions and content staff role with only the access it needs.

### Part B: public website and approved facts
- Home, courses, contact and enquiry form, in English and Hindi.
- One approved knowledge base for course, batch, duration, schedule, fee and location, with who approved it and when.

### Part C: enquiries and admission
- Tables: enquiries, enquiry_messages, follow_ups.
- Consent, spam protection, stages, owner, follow-up date, and conversion to a student without typing again.
- Assistant in Hindi and English that answers only from the knowledge base, says it is automated, and hands over to staff when unsure.
- At least 40 test questions, including fee questions with no approved answer. It must never invent one.

### Part D: achievements, events and showcase
- Achievements: a teacher nominates, authorised staff approve, reject or ask for changes. The private record is stored apart from any public story.
- Never guess a student's personal journey, difficulty or result from a photo or clip. Only facts given and approved by staff.
- Events, alumni stories, certificates.
- Nothing public without staff approval and recorded permission from the person. Withdrawal removes it. Saying no never affects teaching or feedback.
- Activity ranking from teacher marks on the same activity or the same rubric only, showing how many assessments it rests on. Off by default.

### Part E: media and consent library
- Photos, clips and posters with owner, source event, date, intended use and approval state.
- Consent for learning use and consent for public use are two separate records. One never implies the other.
- Withdrawal, retention and deletion rules, and an audit trail of access, approval, publication and removal.
- File size and type checks, and a malware scan, before anyone else can open a file. Private storage with short-lived links.

**Phase 5 is done when** an enquiry becomes an admitted student in one run, an unknown fee question goes to staff, removing permission takes a story off the site, and media with learning consent only cannot be used in public.

---

## Phase 6: Batch campaigns and publishing

**Goal:** approved promotion with honest publishing status. No video editing here.
**Read in VISION.md:** section 5.4, except the parts about AI CarryON, which `docs/DECISIONS.md` replaces.
**Blocked until decided:** D8 (social accounts and who approves).

### Part A: batch campaigns
- A campaign for a new batch, workshop or event, built only from approved facts: course, dates, time, place, contact.
- Reusable announcement templates and captions. The official logo is used unchanged.
- Refuse invented numbers, seats, urgency, discounts and claims such as guarantees.
- Campaigns stay apart from learning records. An achievement is linked only when staff approve that use and consent for public use is recorded.

### Part B: upload and approval
- Upload a finished video, title, caption, thumbnail, preview for each place, approve, download.
- Consent for public use is checked before approval and again before publishing.
- Staff approve the exact version they watched.

### Part C: calendar and publishing
- One-off, daily, weekly and fortnightly, with pause and edit.
- Statuses: draft, awaiting approval, scheduled, publishing, published, failed.
- Official YouTube and Meta APIs only. Never a username and password login, never browser automation.
- Tokens encrypted, with disconnect. "Published" only after the platform confirms, with the link saved. Manual fallback always available.
- Basic performance figures only where the platform provides them.

**Phase 6 is done when** an approved video is published to a connected test channel with a saved link, a failed upload shows as failed, and disconnecting removes the token.

---

## Phase 7: Short Video and Story Editor

**Goal:** staff turn a raw recording into a short vertical video without leaving WellTalk. Vertical 9:16 only.
**Read in VISION.md:** section 5.4, except the parts about AI CarryON.
**Blocked until decided:** D9 (Remotion or FFmpeg alone, after checking the licence and cost).
**Starts only** after the pilot, and only if staff want to edit inside WellTalk.

Rules for the whole phase: original files are never changed. Licensed music only. The logo is used unchanged. Consent for public use is checked before approval and again before publishing.

### Part A: media and render worker
- Upload clips and photos into the Phase 5 library, with preview.
- Render in a separate worker in our own stack, with progress, retry, clear failure and size limits.

### Part B: Quick Story Creator
- One photo or short clip, an approved template, text and music, ready to share.

### Part C: Promotional Short Editor
- Trim, split, join and arrange clips; crop to 9:16; sound and speed.
- Titles, subtitles checked by staff, music, simple transitions, intro and outro.
- Saved versions, so unfinished work can be continued.

### Part D: AI-assisted drafts
- Script, structure, titles and captions from approved facts only, as an editable draft.
- Staff change and approve everything. AI never publishes and never invents achievements, claims, fees or offers.

### Part E: exports
- Versions for YouTube Shorts, Instagram Reels and Stories, and Facebook Reels and Stories, published through Phase 6.
- WhatsApp Status is shared by hand.

Not in this phase: long videos, several cameras, cinematic effects, or replacing professional editing software.

**Phase 7 is done when** a staff member turns a raw recording into an approved short with subtitles and the logo, the original file is unchanged, and a video without consent for public use cannot be approved or published.

---

## Phase 8: Optimise and scale

**Goal:** keep what helps, fix what does not, remove what is unused.
**Read in VISION.md:** sections 9 (Phase 4), 10 and 15.
**Needs:** real usage. Do not start on sample data.

### Part A: learn from use
- Teacher time, feedback completion, practice participation, support questions. Interview teachers and students.
- Decide for each feature: keep, change or remove. Record it.

### Part B: quality
- Improve prompts from reviewed examples, with permission. Accessibility and slow-phone review.
- More practice modes only where students asked for them.

### Part C: reliability and security
- Load tests, background jobs, caching where measured, alerts, token expiry handling.
- Second restore drill, dependency and access review, retention and consent review, AI cost per student.

**Phase 8 is done when** the report on value, cost, reliability and data handling is accepted, and the next roadmap is based on it.

---

## Prompts to paste into Claude Code

### Start a phase (change the number)

```text
We are starting Phase 1 of WellTalk.
Read CLAUDE.md, docs/STATUS.md, docs/DECISIONS.md, docs/DESIGN.md, and in docs/PHASES.md read "Rules for every phase" and "Phase 1".
Read the VISION.md sections that phase names.
Inspect the repository. Then report: what exists, gaps and risks, data changes, screens, security points, plan for each part, test plan, and any open decision that blocks us.
Write no code yet. Wait for my approval.
```

### Build one part

```text
Approved. Build Phase 1, Part A only, on its own branch.
Make it a working, tested system with real database operations, not placeholder screens.
Run every check in CLAUDE.md and fix failures. Then update docs/STATUS.md, commit, open a pull request, show me the real test output and how to check it myself, and stop.
```

### Continue in a new session

```text
Read CLAUDE.md and docs/STATUS.md. Tell me in five lines where we are and what is next, check that main is clean and tests pass, then build the next part only. Stop after its pull request.
```

### Close a phase

```text
Close Phase 1. Check every line under "Phase 1 is done when" by running it, not by reading code.
Give the end of phase report from "Rules for every phase". List anything partial or mocked honestly. Fix failures before saying the phase is done.
```

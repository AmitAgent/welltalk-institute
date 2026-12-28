# Decisions

## Open: these block a phase

| ID | Question | Blocks | Answer | Confirmed by, date |
| --- | --- | --- | --- | --- |
| D3 | Some students are under 18 (confirmed by the product owner, 28 December 2026). Still open: how must a parent's consent be verified, and what must the wording say? Needs legal advice (India's DPDP rules, main duties from May 2027). Until then the app records consent with placeholder wording. | Phase 2 go-live, Phase 4 | | |
| D4 | Do students see marks, or only written feedback? Do group members see group feedback, their own, or both? | Pilot | Built so that the teacher chooses for each activity whether students see the mark, off by default. Group members see both, labelled as two different things. WellTalk still has to confirm it | Built as asked by the product owner, 28 December 2026 |
| D5 | Which recordings may be kept, and for how long? | Phase 4 | | |
| D6 | Approved course, batch, duration, fee and location details | Phase 5 | | |
| D7 | Who answers enquiries and follow-ups? | Phase 5 | | |
| D8 | Which social accounts, and who approves public content? | Phase 6 | | |
| D9 | Remotion with FFmpeg, or FFmpeg alone? Check Remotion's licence and cost for WellTalk's staff size first. | Phase 7 | | |

## Open: build configurable, do not wait

- May the Director read teachers' original notes? Until answered: no.
- Can a teacher change feedback after the student has read it? Until answered: yes, as a new version with a reason.
- Real course and batch names. Until answered: only marked sample data.
- Monthly limit for hosting and AI, and which provider. Until answered: AI is off.
- When is a topic explained again? Until answered: when fewer than 7 of 10 answers were right.
- May students see the record of questions they were asked in class? Until answered: no, teachers only.
- May students themselves send their written practice to an AI? Until answered: only adults, only when AI is switched on, after seeing the text, 5 times a day.
- Do all teachers of a course share one question bank and one list of practice? Until answered: yes.

## Open: to ask WellTalk

These do not block Phase 2. Where one touches a decision above, its number is given.

**Teaching and feedback**

- What does each teacher write down after an activity today?
- Is there one shared set of criteria, or does each activity have its own?
- How are marks out of 10 used today, and which activities can be compared?
- What happens when a student cannot answer questions about the shared material?
- Which batch levels and learning goals are official?
- Which activities are most common, and which help students most?
- Do students hand in answers or recordings today, or practise on their own?
- What may students see at once, and what must a teacher approve first? (D4)

**Recordings, consent and achievements**

- Which student recordings may be stored, for how long, and who may open them? (D5)
- What information and consent are needed before an alumni story is published?
- What consent is collected today for photos, videos, names, voices and testimonials, and can it be withdrawn? (D3)
- Does WellTalk want a record of student achievements with nominations, and who approves them?

**Operations and promotion**

- Which enquiry, admission and office tasks cause real trouble today? (D7)
- Who makes posters, videos and WhatsApp statuses today, and how are they requested, approved and published?
- How are start dates, timings, course descriptions and free seats confirmed before they are advertised? (D6)
- Which channels are really used, and who may publish on each account? (D8)
- Does WellTalk need to know which campaign, poster or video an enquiry came from?

## Decided

| Decision | Reason |
| --- | --- |
| Separate WellTalk app and database, not an institute inside Institute OS | Institute OS is built for schools: guardians, fees and a very large menu |
| Teachers evaluate; marks are optional; approval before sharing | Product principle |
| AI practice feedback is separate from teacher evaluation | Product principle |
| WhatsApp is supported by sharing links, not replaced | Current habit of the institute |
| D1: core code (database layer, sign-in, permissions, audit) is written new, from the official docs of Next.js, Better Auth, Drizzle and PostgreSQL. Nothing is opened, copied or adapted from Institute OS | Decided by the product owner, 28 December 2026 |
| The app and tests connect as a restricted database role, and the institute scope is set per transaction | Row-level security then really applies and cannot leak between requests. Phase 1 plan approved 28 December 2026 |
| One person can hold several roles | Phase 1 plan approved 28 December 2026 |
| Audit entries hold ids and names of changed fields, never values | The log cannot collect personal data. Phase 1 Part A, 28 December 2026 |
| WellTalk is fully independent. Institute OS and AI CarryON are references for ideas only: no copied code, no shared database and no connection, unless the product owner changes this. It replaces "sharing is reviewed after the pilot" and the reuse described in VISION.md sections 5.4, 6 and 9 | Decided by the product owner, 28 December 2026 |
| Video rendering will run in a separate worker inside our own stack, not in a second backend | Decided by the product owner, 28 December 2026 |
| D2: students have both an email and a phone. Sign-in is by email and password; the phone is for contact only | Decided by the product owner, 28 December 2026. It replaces "a student without email can have a record and no login" from Part C |
| Two-factor is required for a Director. Without it they are signed in but may do nothing. Only a script on the server can remove it | Requested by the product owner, 28 December 2026 |
| A Director cannot make a reset link for another Director | One Director must not be able to take over another's login. Requested by the product owner, 28 December 2026 |
| One running server serves one institute, named in `INSTITUTE_ID`. It is never read from the request | Nothing the browser sends can choose the institute. Several institutes on one server would need a new decision. Phase 1 Part C, 28 December 2026 |
| Better Auth's own web addresses are not opened; only our services call it | They would let a Director switch two-factor off. Our services add the limits, permissions and audit entries. Phase 1 Part C, 28 December 2026 |
| Someone with several roles gets one menu with every home, and no switch | All their permissions always apply, so a switch would only hide pages. Phase 1 Part C, 28 December 2026 |
| `uqr` draws the two-factor QR code in the browser | The secret must not go to an outside QR service. Small, no dependencies. Phase 1 Part C, 28 December 2026 |
| A Director stays signed in for 1 day, a teacher or student for 7, counted from sign-in. Someone with several roles gets the shorter time | Decided by the product owner, 28 December 2026 |
| The last Director who can sign in can never be removed. An invited Director who has not accepted does not count | Decided by the product owner, 28 December 2026 |
| Pictures in this repository never show QR codes, two-factor keys, backup codes, links or passwords, not even test values | The repository is public. Decided by the product owner, 28 December 2026 |
| Colours come from the WellTalk logo | Requested by the product owner, 28 December 2026 |
| A student under 18, or with no date of birth, cannot be invited, use a link or sign in until the age and any needed consent are recorded. Withdrawing consent ends their sessions | Decided by the product owner, 28 December 2026 |
| Consent records are only ever added, never changed. A withdrawal is a new record | Decided by the product owner, 28 December 2026 |
| Teachers see the names of students in their own current batches, and no contact details, dates of birth, parent details or consent | Decided by the product owner, 28 December 2026. Leaving out email and phone as well is our choice: nothing a teacher does yet needs them. Confirmed by the product owner, 28 December 2026 |
| A Director's email can be changed only by that Director once they have a login, and nobody can take away their own Director role | One Director must not be able to take over another's login. Confirmed by the product owner, 28 December 2026 |
| There is no `teacher_profiles` table, although PHASES.md lists it | A teacher has nothing to store beyond name, email, roles and batches. It is added when a real field needs it. Phase 1 Part D, 28 December 2026 |
| Every teacher who has a batch today shares its activities. When their time in the batch ends, or the batch is archived, they no longer see them | The same rule as for the batch itself. Phase 2 Part A, 28 December 2026 |
| An activity's criteria are a list of names in the activity, not a table `activity_criteria` | They have no weights or marks of their own. A table is added when they do. Phase 2 Part A, 28 December 2026 |
| An activity can start only on or after its day, because the day decides who is on the list. Before the start the list can follow the batch both ways; afterwards nobody is taken off | A student moved to another batch on the same afternoon must keep the morning's activity. Phase 2 Part A, 28 December 2026 |
| Everyone who teaches the batch today shares its notes and feedback and can correct them. The Director does not see notes, marks or feedback, unless they teach the batch | The rule for the batch itself, and "may the Director read original notes? Until answered: no". Phase 2 Part B, 28 December 2026 |
| A note is a draft while it is typed. "Save" makes it the original, which nobody can change. A correction is a new version with a reason | The original must be what the teacher meant to record, not every key press. Phase 2 Part B, 28 December 2026 |
| `evaluation_criteria` from PHASES.md is a list of tags in the note. Notes have their own append-only table, `evaluation_notes` | Tags carry no mark of their own. A separate table lets the database refuse any change. Phase 2 Part B, 28 December 2026 |
| Once an activity has notes it can only be archived, and its day, mode and highest mark stay. Once a group's feedback is shared, its members stay | Otherwise a mark or a shared text would change its meaning afterwards. Phase 2 Part B, 28 December 2026 |
| Unsent notes stay on the device, unencrypted, until they are sent, the person signs out, or 7 days have passed. The teacher sees that they exist and the day they are deleted. Another person's sign-in on that device removes them. WellTalk stores ids with them, no names; what the teacher types is kept as typed | A lost connection must not lose a note, and a lost phone must not keep one for ever. The 7 days were asked for by the product owner, 29 December 2026 |
| Only the words of the note go to the AI provider: no tags, mark, title, batch or ids. Names, contacts and ages are replaced first | The least that is needed for wording. Phase 2 Part C, 28 December 2026 |
| Everything a teacher makes from an AI draft says "Wording helped by AI". "Write my own" starts empty and does not | It must be true, not a guess about how much was changed. Phase 2 Part C, 28 December 2026 |
| The mark a student sees is the one in the note that the shared feedback was written from | A corrected mark appears only after the teacher approves again. Phase 2 Part D, 28 December 2026 |
| A corrected feedback says "Corrected on" with the date. The student does not see the reason or the earlier version | The reason can name another student. Phase 2 Part D, 28 December 2026 |
| Progress for the Director covers the last 30 days: one feedback for each student who took part, or for each group in a group activity | Extra feedback for one group member is welcome but not expected. Phase 2 Part D, 28 December 2026 |

| Before a note goes to the AI, the teacher sees the exact text, can hide more words, and must agree. The server works the text out again and sends it only when it is the same | Asked for by the product owner, 29 December 2026 |
| Nothing about a student under 18 goes to the AI, nor about a group with such a member, present or absent. Unknown age counts as under 18. One setting, `AI_UNDER_18`, changes it. The teacher reads only "not available for this feedback" | Until D3 is answered. Asked for by the product owner, 29 December 2026. Counting absent members and unknown ages is our choice |

| Production is a container setup for one server: HTTPS by Caddy, the app, PostgreSQL 16. Migrations and the first Director run from a second image, so the app never has the owner's password | Works on any server, no new service in the app. Phase 2 Part E, 29 December 2026. The hosting itself is still open |
| Backups are locked with a public key. The key that opens them never touches the server | Someone who takes over the server cannot read old backups. A lost key means lost backups, so it needs two safe places. 29 December 2026 |
| A deployed database is never rolled back by a migration's undo file. The way back is the last backup, in a new database | An undo file can delete records. 29 December 2026 |
| Every page is made for one request, and scripts run only with that request's nonce | A strict security header needs it. 29 December 2026 |

| Uploaded files sit behind one small interface (`src/modules/files/store.ts`): a private folder now, a service that speaks S3 later. They go out only through our own address, which works for one signed-in person and 5 minutes, and asks again whether they may | Asked for by the product owner, 29 December 2026. The S3 version is not built: it needs an account |
| `pdfjs-dist` reads the text of a PDF, in its own thread with limits on time (15 seconds), memory, size (10 MB) and pages (60) | Mozilla's reader, kept up to date, and nothing from the file is run. A file made to do harm is stopped with its thread. Phase 3 Part A, 29 December 2026 |
| `pdfkit` writes PDFs, with the font Noto Sans Devanagari (Open Font License) kept in `src/assets/fonts` | It joins Hindi letters correctly and needs no browser on the server. Phase 3 Part A, 29 December 2026 |
| Lesson material belongs to one batch and is shared by its teachers, like activities. The Director does not see it, unless they teach the batch | The rule for activities. Phase 3 Part A, 29 December 2026 |
| Material has versions. An approved version never changes, and the database refuses to publish any other. Students get the PDF itself only when the teacher ticks it | The same rule as for feedback. A PDF can be under copyright or hold more than the lesson. Phase 3 Part A, 29 December 2026 |
| Material is drafted from the pages a teacher chooses, about five at most, after they have seen the exact text. Names of everyone at the institute, contacts and ages are taken out first | The same care as for notes. The rule for under-18s does not apply, because no student is the subject. Phase 3 Part B, 29 December 2026 |
| An AI item is kept only when its quote is on the page it names, and removed when it says what was taught. Drafting a section again replaces the AI's items and keeps the teacher's | Asked for by the product owner, 29 December 2026. The server checks it, not the model |
| Every AI request shares one monthly budget, whatever it is for (`src/modules/ai/budget.ts`) | One number to watch. Phase 3 Part B, 29 December 2026 |
| Right answers are in their own tables (`question_keys`, `quiz_keys`). The student side reads them in one function, only after the closing time, and not while another class is still answering the same question | They must not leave the server early, not even by mistake. Phase 3 Parts C and D, 29 December 2026 |
| Every teacher of a course shares its question bank. A quiz copies its questions, so a later change in the bank does not change it | A result must keep its meaning. Phase 3 Part C, 29 December 2026 |
| A quiz is picked by topic, difficulty and way of answering, the same number in every set, and no question is in two sets. The questions used least come first | Asked for by the product owner. "Similar difficulty" is what the teacher wrote on the question. 29 December 2026 |
| Another try needs a teacher and a reason, and is possible only until the quiz closes. A closed quiz never opens again | Afterwards students have seen the answers. 29 December 2026 |
| Written answers are marked right, partly right or not right, by a teacher only. There is no AI suggestion. A changed mark is a new version with a reason | The rule for notes. Leaving the suggestion out is the safer choice. 29 December 2026 |
| Results are counts, such as "2 of 3 right", without percentages. A topic is listed "to explain again" when fewer than 7 of 10 answers were right (`RIGHT_OF_TEN`) | A plain rule that a teacher can check. The number is our choice and easy to change. 29 December 2026 |
| Questions asked in class have their own table and are seen by teachers of the batch only | They are not marks and not quiz results. Whether students should see them is for WellTalk to say. 29 December 2026 |
| Practice belongs to a course and is shared by its teachers. Students see it when it is given to them or their batch, or offered to the whole course | The same rule as the question bank. Phase 4 Part B, 29 December 2026 |
| Four kinds, all without recordings: build a sentence, grammar, vocabulary in context, and written answers to speaking prompts with a countdown | No microphone, sound or video before D3 and D5. 29 December 2026 |
| The countdown in practice is a guide. Nothing is cut off when it ends | Practice is not an exam. Quizzes keep the server's limit. 29 December 2026 |
| A typed answer that is not on the teacher's list is called "Not one of the checked answers", not wrong. Capitals, spaces and the full stop do not count | It may still be good English. 29 December 2026 |
| AI practice feedback covers only written answers to speaking prompts, only when the student asks, and after they have seen the text that is sent. At most 5 times a day for each student (`PER_DAY`) | It has its own module and table. The under-18 rule for teacher's notes applies here too. One student cannot use up the budget. 29 December 2026 |
| AI points without the student's own words, about the person (confidence, accent, effort), or with a score are removed. If none is left, the student is told that there is no feedback | Never a judgement of personality and never a default. 29 December 2026 |
| Teachers of a student's batches can read what the student handed in, with AI feedback labelled. The student is told so on the page | Assigned practice needs to be seen. 29 December 2026 |
| The growth profile shows feedback, marks, quiz results, practice and AI practice feedback as separate entries with source and date. Nothing is added up | Product principle. Phase 4 Part D, 29 December 2026 |
| Next steps come from fixed rules in `src/modules/growth/rules.ts`, without AI: practice a teacher gave, the newest feedback's next step, a topic below 7 of 10 right in its newest quiz, then practice below 7 of 10. At most 3, from the last 60 days | Each reason can be said in one sentence. The numbers are our choice and easy to change. 29 December 2026 |
| Practising a topic after a quiz ends the suggestion about it | The next quiz has to show whether it helped. 29 December 2026 |
| A teacher's change or removal belongs to one piece of evidence. New evidence gives a new suggestion | A removal must not hide a later problem. 29 December 2026 |
| Compared are only: marks for the same type of activity out of the same highest mark, quiz topics of the same difficulty with 3 or more questions, and the same practice on another day | "Compare only similar tasks." Without two such days it says "Not enough evidence yet". 29 December 2026 |
| Every teacher of a batch the student is in today sees the whole profile, also what came from another batch. The Director sees numbers for the institute only | The approved scope: the student and the teachers of their batches. 29 December 2026 |

| The student's home has one list "To do": quizzes that are open, practice a teacher gave, and feedback not opened yet. What closes first comes first, five are shown, and nothing is counted, coloured or rewarded | Asked for by the product owner, 29 December 2026. It is worked out from the records each time, so finished work leaves by itself |
| WellTalk remembers that a student opened a piece of feedback, only to take it off that list. Nobody else is shown it. A corrected version waits again | The least that is needed. Whether teachers should see it is for WellTalk to say. 29 December 2026 |
| Work from a batch the student has left is not in the list. Feedback from there stays under "Your feedback" | They cannot do that work any more, but what was said to them stays theirs. 29 December 2026 |

| The Director and office staff get no AI assistant. They get clear pages with numbers and lists | Decided by the product owner, 29 December 2026. The assistant for enquiries in Phase 5 is for visitors, not for staff |
| The Director's overview answers three questions: what needs me, what is happening, what changed. Every number opens the list it was counted from, and both come from the same reading of the records | Asked for by the product owner, 29 December 2026. No percentages, scores, ranks or charts |
| The Director sees titles, names and counts. No note, mark, feedback, answer or result is read for these pages | The rule since Phase 2, now also for quizzes and practice. 29 December 2026 |
| "What is happening" covers 30 days. A note counts as late when it was saved more than three days ago and nothing was shared | The three days were asked for by the product owner, the 30 are our choice. 29 December 2026 |

| Announcements appear only inside WellTalk. Nothing is sent. The screen says so, and "Copy text" helps to send it by hand | Asked for by the product owner, 29 December 2026. Phase 5 Part A |
| The Director writes to everyone or to one batch, a teacher only to a batch they teach today. A Director can correct or take down any announcement, a teacher only their own | A teacher must not change the Director's words. The second sentence is our choice. 29 December 2026 |
| A correction is a new version. Readers see the newest and that it was corrected; it is new to them again. One that was taken down cannot come back | Old words must not return with an old date. 29 December 2026 |
| The writer sees how many opened the newest version, never who. In a batch with one student that number says who it was | Asked for by the product owner, 29 December 2026 |
| The demo has its own local database, `welltalk_demo`. Its commands build the address from fixed parts and accept no other name, and all other commands refuse it | It must never touch the development database. 29 December 2026 |
| The demo is filled through the same services as the pages, with the clock set to an earlier day while they run. Its passwords are made each time and kept only in `.demo/`, which git ignores | It shows nothing the app could not make, and no protection is switched off for it. 29 December 2026 |
| When a request gets no answer, the form stays with what was typed. Creating something is not repeated by itself | The error page threw the words away. Only the person can see whether it was saved. 29 December 2026 |
| Only the menu fetches its pages in advance. A tapped link shows a thin line at the top at once | Lists of links made 20 and more extra requests on a slow phone. A loading page would answer 200 instead of 404 for a record someone may not see. 29 December 2026 |

## Assumed: easy to change

- Dates and ages follow the time in India. `TIME_ZONE` changes it.
- Ways to receive consent in the list: signed form, in person, phone call, written message. Relationships: mother, father, legal guardian. Both lists stay until WellTalk has checked them, and legal advice may change them.
- A parent's name and phone are kept only while the student is under 18. The consent record keeps the parent's name.
- Importing students adds records only. The Director makes each invitation link afterwards.

- English interface first, built so Hindi can be added.
- A student can be in several batches, and a batch can have several teachers.
- Marks have a maximum of 10 unless the teacher changes it.
- Absent students get no evaluation.
- An invitation lasts 7 days, a reset link 1 day.
- Five tries in 15 minutes for one account, 150 for one address. Passwords have at least 10 characters.
- A Director may add another Director and may remove another Director's access. Nobody can remove their own.
- Versions held back because tools do not support the newest yet: TypeScript 6.0 (typescript-eslint needs below 6.1) and ESLint 9.

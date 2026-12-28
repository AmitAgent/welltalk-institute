<p align="center">
  <img src="docs/design/welltalk-logo.png" alt="WellTalk, Institute of English Language" width="320">
</p>

<h3 align="center">A learning platform for an English communication institute</h3>

<p align="center">
  <a href="https://github.com/AmitAgent/welltalk-institute/actions/workflows/ci.yml"><img src="https://github.com/AmitAgent/welltalk-institute/actions/workflows/ci.yml/badge.svg" alt="CI status"></a>
</p>

WellTalk helps students speak better English, and helps teachers give useful feedback without extra paperwork.

A teacher watches a student in a debate or presentation and writes a short note on a phone. AI helps turn that note into clear feedback. The teacher checks it, approves it, and only then does the student see it.

> **Status: in active development.** Nothing is live and there is no real student data. The [status table](#status) shows what exists today and what is only planned.

## The idea

```mermaid
flowchart LR
  Teach --> Practise --> Perform --> Evaluate --> Improve --> Teach
```

Most of this already happens in a good classroom. What gets lost is the record: what the teacher noticed, what the student should practise next, and whether it helped.

## What we are building

**For teachers**
- Create any speaking activity: debate, presentation, role-play, storytelling, podcast, group discussion
- Record quick notes for a student or a group, with an optional mark
- Review, edit and approve feedback before it is shared
- Turn a lesson or PDF into practice material and short quizzes

**For students**
- One clear next step after each activity
- Teacher feedback and history in one place
- Speaking, grammar and vocabulary practice between classes
- Progress built from real evidence, with the source and date shown

**For the Director**
- Courses, batches, teachers and students
- Which students have received feedback, and what needs attention
- Enquiries and admissions, answered only from approved information
- Student achievements, nominated by teachers and approved before anyone sees them publicly
- New batch announcements and promotional videos, checked by staff before publishing

## Rules the product keeps

1. **The teacher evaluates.** AI helps with wording. It does not grade classroom performance.
2. **AI-drafted classroom feedback needs a teacher's approval** before a student can see it.
3. **The original note is never overwritten.** A correction is a new version with a reason.
4. **You can always see who said it.** Teacher feedback and AI practice feedback look different and are stored separately.
5. **No invented facts or scores.** If there is not enough evidence, the product says so.
6. **It works without AI.** If AI is off or fails, teachers can still finish their work.
7. **Learning records and promotion stay apart.** Permission to record for learning is never permission to publish, and saying no to publicity never affects a student's teaching or feedback.
8. **Honest promotion.** Dates, fees, seats and results come from approved facts. No invented urgency or promises.

## What we are not building

WellTalk is not a school management system. There is no plan for report cards, monthly fee ledgers, a parent portal, transport, or an alumni social network. AI will not replace a teacher's judgement, and a student leaving a quiz page will never be treated as proof of cheating.

New ideas are sorted into **include, explore, defer or reject**, based on whether they solve a problem seen in real classes.

## How it looks

The screens below use sample data.

| Teacher | Student |
| --- | --- |
| <img src="docs/screenshots/phase-2/note-desktop.png" alt="A teacher writes a note about a student, sample data" width="560"> | <img src="docs/screenshots/phase-2/student-home-hand-phone.png" alt="Student home on a phone with the next step and new feedback, sample data" width="220"> |

## Status

| Phase | What it delivers | State |
| --- | --- | --- |
| 1 | Foundation, design system, sign-in, people and batches | **Finished** |
| 2 | Teacher feedback loop and first pilot | **Built, in review.** The pilot has not started |
| 3 | Learning material and quizzes | **Built, in review** |
| 4 | Practice Lab and growth profile | **Partly built, in review.** No recordings yet |
| 5 | Institute operations, enquiries, achievements, and media with consent | Planned |
| 6 | Batch campaigns, uploading a finished video, approval and publishing | Planned |
| 7 | Short Video and Story Editor, only after the pilot and only if staff want it | Planned |
| 8 | Improvements from real use | Planned |

**In review** means that it works with sample data and passes the automated tests, but is not merged and no teacher or student has used it. AI has been tested only with a stand-in, not with a real provider. Day-to-day progress is in [docs/STATUS.md](docs/STATUS.md).

## Technology

WellTalk is an independent product with its own code, database, sign-in and deployment.

Next.js, React and TypeScript, with PostgreSQL 16 and Drizzle. Tested with Vitest and Playwright on every pull request.

Some decisions behind it:

- **Data isolation in the database.** Row-level security separates each institute's data, and the app connects with a restricted role, so a mistake in the code is not the only thing protecting it.
- **Append-only audit log.** Records cannot be changed or removed, even by the table owner.
- **Permissions on the server.** Hiding a button is never treated as security.
- **Accessible by default.** Contrast, keyboard use and small screens are covered by tests.

## Privacy

Some students are under 18, so privacy is part of the design. A consent record exists, with placeholder wording until legal advice arrives. Still needed before any real data is used: the legal wording, retention rules and private storage.

Voice recordings, planned for Phase 4, will need separate consent. Publishing a name, photo, voice or story, planned for Phase 5, will need its own permission, which can be withdrawn.

## Run it locally

You need Node.js 22 and Docker. Follow [docs/SETUP.md](docs/SETUP.md), then open `http://localhost:3000`.

## Documents

| Document | What it covers |
| --- | --- |
| [Vision](docs/VISION.md) | The full product idea |
| [Phases](docs/PHASES.md) | What each phase includes and when it is done |
| [Design](docs/DESIGN.md) | Colours, type and screen rules |
| [Decisions](docs/DECISIONS.md) | What is decided and what is still open |

## Ownership

Built by [Amit](https://github.com/AmitAgent). The WellTalk name and logo belong to WellTalk Institute.

The code is public to read. No licence is given to copy, reuse or redistribute it.

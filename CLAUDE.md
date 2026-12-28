# WellTalk: rules for Claude Code

WellTalk is a learning platform for an English communication institute. Learning cycle: teach, practise, perform, evaluate, improve, repeat. It is not a school ERP and not a chatbot.

## Read first, in this order

1. `docs/STATUS.md`: where the work stands
2. `docs/PHASES.md`: only the current phase, plus "Rules for every phase"
3. `docs/DECISIONS.md`: what is confirmed, assumed and open
4. `docs/DESIGN.md`: before any screen work
5. `docs/VISION.md`: only the sections the current phase names

## Rules that never bend

- The teacher evaluates real classroom performance. AI only drafts wording.
- Nothing AI-drafted reaches a student before a teacher approves it. The one exception is AI practice feedback (Phase 4), which is always labelled as AI.
- The teacher's original note and mark are never overwritten. A correction is a new version with a reason.
- Teacher marks, AI practice feedback, quiz results, group results and individual results are stored and shown separately. Never convert one into another.
- Never invent institute facts: fees, schedules, policies, names, outcomes. If a fact is missing, add it to `docs/DECISIONS.md` under Open and make it configurable.
- Every permission is checked on the server, in the service, before the database is touched. Hiding a button is not a check.
- If AI is off, slow or over budget, the person can still finish the job by hand.
- No real student data until the go-live checklist in Phase 2 is signed.

## Stack

Next.js (App Router), React, TypeScript strict, PostgreSQL 16, Drizzle, Better Auth, Tailwind, Zod, Vitest, Playwright. One app, one database, modules in `src/modules/`. No microservices and no agent frameworks. Record any stack change as a decision first.

Layers: page or route calls a service; the service checks permission, validates with Zod, uses the database and writes the audit log. Pages never query the database.

## Database

- Every tenant-owned table has `tenant_id` and a row-level security policy.
- Schema change means a new migration plus a rollback file. Never edit a migration that has been merged.
- Never run a reset, drop or truncate on anything except the local or test database, and only after checking the address.

## Secrets

Never commit keys, tokens, service-account files or real people's data. Keep `.env.example` current with names only.

## Before saying something is done

Run and report the real output of: format check, lint, type-check, unit tests, database tests, Playwright, build. Say plainly what is finished, partial or mocked. Never describe a placeholder as a feature.

## Git

One branch per part, for example `phase-2/part-b-notes`. Small commits. Open a pull request at the end of each part. Never push to `main` directly and never force-push `main`.

# Decisions

## Open: these block a phase

| ID | Question | Blocks | Answer | Confirmed by, date |
| --- | --- | --- | --- | --- |
| D2 | Do all students have email, or do we need phone sign-in? Phone needs a paid message provider. | Phase 2 | | |
| D3 | Are any students under 18? If yes, how is a parent's consent collected? Needs legal advice (India's DPDP rules, main duties from May 2027). | Phase 2 go-live, Phase 4 | | |
| D4 | Do students see marks, or only written feedback? Do group members see group feedback, their own, or both? | Phase 2 Part D | | |
| D5 | Which recordings may be kept, and for how long? | Phase 4 | | |
| D6 | Approved course, batch, duration, fee and location details | Phase 5 | | |
| D7 | Who answers enquiries and follow-ups? | Phase 5 | | |
| D8 | Which social accounts, and who approves public content? | Phase 6 | | |

## Open: build configurable, do not wait

- May the Director read teachers' original notes? Until answered: no.
- Can a teacher change feedback after the student has read it? Until answered: yes, as a new version with a reason.
- Real course and batch names. Until answered: only marked sample data.
- Monthly limit for hosting and AI. Until answered: AI is off.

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
| Sharing parts with Institute OS is reviewed after the pilot. Until then WellTalk shows no "Powered by Institute OS" label | Decided by the product owner, 28 December 2026 |
| Email and password sign-in for now. A student without email can have a record and no login. D2 stays open | Requested by the product owner, 28 December 2026. Phone sign-in would be one plugin and one form |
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

## Assumed: easy to change

- English interface first, built so Hindi can be added.
- A student can be in several batches, and a batch can have several teachers.
- Marks have a maximum of 10 unless the teacher changes it.
- Absent students get no evaluation.
- An invitation lasts 7 days, a reset link 1 day.
- Five tries in 15 minutes for one account, 150 for one address. Passwords have at least 10 characters.
- A Director may add another Director and may remove another Director's access. Nobody can remove their own.
- Versions held back because tools do not support the newest yet: TypeScript 6.0 (typescript-eslint needs below 6.1) and ESLint 9.

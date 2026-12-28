# Decisions

## Open: these block a phase

| ID | Question | Blocks | Answer | Confirmed by, date |
| --- | --- | --- | --- | --- |
| D1 | Core code (database layer, sign-in, permissions, audit): port from Institute OS, or write new? | Phase 1 Part A | | |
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
| Colours come from the WellTalk logo | Requested by the product owner, 28 December 2026 |

## Assumed: easy to change

- English interface first, built so Hindi can be added.
- A student can be in several batches, and a batch can have several teachers.
- Marks have a maximum of 10 unless the teacher changes it.
- Absent students get no evaluation.

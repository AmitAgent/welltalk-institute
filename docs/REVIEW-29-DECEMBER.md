# Second look at pull requests 6 and 7

29 December 2026. The code of Phases 1 to 3 was read again, looking only for real faults. Each fault below first got a
test that failed, then the fix. The fixes are on `phase-3/demo-ready` only, not on the branches of pull requests 6 and 7.

## Faults found and fixed

| Fault | How serious | In pull request |
| --- | --- | --- |
| A mark is corrected while a feedback draft is open. The teacher approves the draft, and the student sees the **old** mark. The same words could also not be shared again with the corrected mark | High: a student sees a wrong mark | 6 |
| A teacher's note waits in an open tab. Another teacher signs in on the same device. The first tab could save the note in the name of the second teacher, if both teach the batch | High: a record with the wrong author. It needs two tabs and a shared device | 6 |
| One quiz closes while another class still answers the same question. The page hid the right answer, but showed the result and the teacher's comment for a written answer, which can give it away | Medium | 7 |
| A student's unfinished practice answers stayed in the browser tab. The next student on that phone saw them, and could then not hand in | Medium: shared phones are common | 7 |
| A PDF of half a megabyte can unpack into hundreds of megabytes and use up the server's memory. Only a signed-in teacher can upload | Medium | 7 |
| A note is saved, but the answer gets lost with the connection. The next save said that another device had changed the note, and showed the teacher their own words | Low: nothing is lost, but it is confusing | 6 |
| Several requests for AI practice feedback in the same second could pass the limit of 5 a day | Low: the monthly budget still held | 7 |
| A student who was allowed another try and then left the batch still saw "Start", which led to an error | Low | 7 |

## Checked, and nothing found

- Every page and file address without a sign-in: all lead to sign in. The test reads the list of pages from the folders,
  so a new page is tested by itself (`tests/e2e/pages.spec.ts`).
- Another student, a teacher of another batch, a teacher who has just left, and a Director try 23 addresses of one
  student's feedback, quiz, practice, material and growth: all are refused.
- Another institute: every table has a row-level rule, and a test tries each table.
- Right answers before a quiz closes: not in a page, its source, a refusal or a PDF.
- Two devices, a double press and a repeated request: starting and handing in a quiz, handing in practice, saving and
  sharing feedback count once.
- Removed access and withdrawn consent: 12 pages of Phases 1 to 3 close at the next request, in one test.
- Uploads: wrong type, too large, too many pages, damaged, locked and strange file names are refused or made safe.

## The slow two-factor test

It once reached its limit of 5 seconds. The test signed in again for every wrong code, which made 14 password hashes.
A hash is slow on purpose, so on a busy computer the time added up. The test now stays at the code step, as a person
would. It checks the same things, and the limit is unchanged.

## Not covered

A real phone, a browser other than Chromium, a virus in a PDF, and an attack by someone who controls the server.

# Go-live checklist

**Nothing here is signed. No real student may be added before every line is signed.** Sample data only until then.

Who signs: **D** the Director of WellTalk, **P** the product owner, **T** the person who runs the server, **L** the legal adviser. A line with two letters needs both. A name here is a real promise, so nobody signs for someone else.

## 1. Students, parents and consent

- [ ] **Legal advice on a parent's consent is received** (decision D3): how it is verified, who may give it, and the wording.
- [ ] **The real wording replaces the placeholder.** Add it as a new version in `src/modules/people/consent-wording.ts` and make it current. Never change a version that was used.
- [ ] No consent recorded with the wording `placeholder-1` is relied on. Each of those parents is asked again: withdraw the old record, then record the new consent.
- [ ] Parents and students are told in plain words, in English and Hindi, what is stored, why, who sees it, how long, and how to have it corrected or deleted.
- [ ] The Director knows how to withdraw a consent in WellTalk, and that it ends the student's access at once.
- [ ] Every student's date of birth is checked against a document, not guessed.

| Signed by | Name | Date |
| --- | --- | --- |
| D | | |
| L | | |

## 2. How long things are kept

WellTalk deletes nothing by itself today. These answers are needed first, and then a way to delete has to be built.

- [ ] How long are notes, marks and feedback kept after a student leaves?
- [ ] How long are the details of a student and a parent kept?
- [ ] How long are the activity log and the backups kept? (Backups: 30 days unless changed.)
- [ ] Who answers a request to see, correct or delete, and within how many days?

| Signed by | Name | Date |
| --- | --- | --- |
| D | | |
| L | | |

## 3. Who can get in

- [ ] The list of people with a role is read aloud once: everyone still works or studies here, and has only the roles they need. Again every three months.
- [ ] There are two Directors with two-factor, so one lost phone does not stop the institute. Each has saved their backup codes on paper.
- [ ] Teachers know that a note is only for teachers, and what a student will see.
- [ ] The list of people who can reach the server, its provider account, the domain and the backup key is written down. Each account has two-factor.

| Signed by | Name | Date |
| --- | --- | --- |
| D | | |
| T | | |

## 4. Server

- [ ] Hosting is chosen (`docs/HOSTING.md`), and the bill has an owner.
- [ ] WellTalk was put live with `scripts/ops/deploy.sh`, and one update was done with it too.
- [ ] HTTPS works without any warning in the browser, `/api/health` says `ok`, and only ports 80, 443 and SSH are open.
- [ ] The sample people are gone: before real students come, the server starts again with an empty database.
- [ ] **The hosting passes on the real address of each visitor.** Sign-in allows 150 tries in 15 minutes from one address. If the app cannot see the address, everyone in the institute shares one limit of 600, and one person can use it up and stop all sign-ins.
  1. Find the header in which the hosting's own proxy writes the visitor's address. Ask the provider or read its documentation.
  2. Make sure the proxy always replaces that header, or adds the address at the end. The app reads the last address in it. If a visitor can write it, they can avoid the limit.
  3. Make sure nobody can reach the app except through that proxy.
  4. Set `CLIENT_IP_HEADER` to the header's name and start the app again.
  5. Prove it: from one connection, open a broken invitation link more than 150 times in 15 minutes until it says "Too many tries". A phone on mobile data must still be able to sign in.
     With `compose.production.yaml` steps 1 to 4 are already done. Step 5 is still needed.
- [ ] Someone gets a message when `/api/health` stops saying `ok`. This is not built: use the provider's monitor.
- [ ] The error log was read after a day of testing, and it holds no name, email, phone number or note.
- [ ] Security updates for the server install themselves, and someone looks once a month.

| Signed by | Name | Date |
| --- | --- | --- |
| T | | |
| P | | |

## 5. Backup proof

- [ ] The nightly backup has run three nights in a row, and `scripts/ops/fetch-backups.sh` brings a copy to another place every day. Someone sees it when that fails.
- [ ] A copy of `.env.production` is in a password manager. Without its `AUTH_SECRET` a restored WellTalk refuses every two-factor code.
- [ ] The private key and its passphrase are in two safe places, not on the server, and two people know where.
- [ ] **One real backup from the real server was restored with `scripts/ops/restore-server.sh` on another machine, and someone signed in to it.**

| Backup file | Restored on | Minutes it took | By |
| --- | --- | --- | --- |
| | | | |

| Signed by | Name | Date |
| --- | --- | --- |
| T | | |
| P | | |

## 6. AI drafts, only if they are switched on

- [ ] The provider's rules on storing what it receives, and on training with it, are read and accepted by the institute.
- [ ] `npm run ai:check -- --yes` was run with the real model, and a teacher read every answer.
- [ ] Teachers know what is taken out of a note before it is sent, and what is not: names of the batch, also in Hindi letters or with one small mistake, contacts and ages are; a nickname, a bigger mistake, or someone outside the batch is not. They read the exact text before it is sent.
- [ ] `AI_UNDER_18` stays `blocked` until D3 is answered.
- [ ] `AI_MONTHLY_BUDGET` is agreed.

| Signed by | Name | Date |
| --- | --- | --- |
| D | | |
| P | | |

## 7. When something goes wrong

| | Name | Phone | When |
| --- | --- | --- | --- |
| A teacher or student cannot sign in | | | |
| WellTalk does not open | | | |
| Someone saw something that is not theirs, or a phone with WellTalk is lost | | | At once, day or night |

- [ ] These people agreed to it.
- [ ] They know the first steps: remove the person's access under People, note the time and what was seen, tell the Director, and delete nothing. The legal adviser says who else must be told, and how fast.

| Signed by | Name | Date |
| --- | --- | --- |
| D | | |

## 8. Product

- [ ] The product owner has done every step of `docs/PHONE-TEST.md` on a real phone, including without a connection, and nothing is left open. Once on an Android phone and once on an iPhone, if students have both.
- [ ] The Director has looked at **What students see** in every batch (D4): marks are hidden and group members see both kinds of feedback, unless the Director chose something else.
- [ ] The pilot plan (`docs/PILOT.md`) is agreed, and week 0 is measured.

| Signed by | Name | Date |
| --- | --- | --- |
| P | | |
| D | | |

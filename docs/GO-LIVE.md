# Go-live checklist

Nothing here is signed yet. Phase 2 Part E completes this list with consent, ages, retention, access review, backup proof and who to call. No real student data before every line is signed.

## Hosting

- [ ] **The hosting passes on the real address of each visitor.** Sign-in allows 150 tries in 15 minutes from one address. If the app cannot see the address, everyone in the institute shares one limit of 600, and one person can use it up and stop all sign-ins.
  1. Find the header in which the hosting's own proxy writes the visitor's address. Ask the provider or read its documentation.
  2. Make sure the proxy always replaces that header, or adds the address at the end. The app reads the last address in it. If a visitor can write it, they can avoid the limit.
  3. Make sure nobody can reach the app except through that proxy.
  4. Set `CLIENT_IP_HEADER` to the header's name and start the app again.
  5. Prove it: from one connection, open a broken invitation link more than 150 times in 15 minutes until it says "Too many tries". A phone on mobile data must still be able to sign in.

## AI drafts, only if they are switched on

- [ ] The provider's rules on storing what it receives, and on training with it, are read and accepted by the institute.
- [ ] `npm run ai:check -- --yes` was run with the real model, and a teacher read every answer.
- [ ] Teachers know what is taken out of a note before it is sent, and what is not: names of the batch, also in Hindi letters or with one small mistake, contacts and ages are; a nickname, a bigger mistake, or someone outside the batch is not. They read the exact text before it is sent.
- [ ] `AI_UNDER_18` stays `blocked` until D3 is answered.
- [ ] `AI_MONTHLY_BUDGET` is agreed.

## Students under 18

- [ ] **Legal advice on a parent's consent is received** (decision D3): how it is verified, who may give it, and the wording.
- [ ] **The real wording replaces the placeholder.** Add it as a new version in `src/modules/people/consent-wording.ts` and make it current. Never change a version that was used.
- [ ] No consent recorded with the wording `placeholder-1` is relied on. Each of those parents is asked again: withdraw the old record, then record the new consent.

| Signed by | Date |
| --- | --- |
| | |

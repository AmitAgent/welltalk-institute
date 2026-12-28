# Go-live checklist

Nothing here is signed yet. Phase 2 Part E completes this list with consent, ages, retention, access review, backup proof and who to call. No real student data before every line is signed.

## Hosting

- [ ] **The hosting passes on the real address of each visitor.** Sign-in allows 150 tries in 15 minutes from one address. If the app cannot see the address, everyone in the institute shares one limit of 600, and one person can use it up and stop all sign-ins.
  1. Find the header in which the hosting's own proxy writes the visitor's address. Ask the provider or read its documentation.
  2. Make sure the proxy always replaces that header, or adds the address at the end. The app reads the last address in it. If a visitor can write it, they can avoid the limit.
  3. Make sure nobody can reach the app except through that proxy.
  4. Set `CLIENT_IP_HEADER` to the header's name and start the app again.
  5. Prove it: from one connection, open a broken invitation link more than 150 times in 15 minutes until it says "Too many tries". A phone on mobile data must still be able to sign in.

| Signed by | Date |
| --- | --- |
| | |

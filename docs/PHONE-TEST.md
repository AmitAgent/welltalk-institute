# Phone test: the full loop, also without a connection

About 45 minutes. You need a computer with Docker, one phone on the same Wi-Fi, and an authenticator app. Use the invented names below and no real ones. Write down the number of each step that goes wrong, and what you saw.

This runs the real production setup on your computer, not the development server. AI is off.

## A. Start (computer)

1. In the project folder: `npm run phone:up`. The first time takes some minutes. It prints an address such as `https://192.168.1.5` and an invitation link for the Director.
2. Open the invitation link. The browser warns about the certificate, because your computer signed it itself. Here, and only here, go on anyway. **On the real address this warning must never appear.**
3. Choose a password, then set up two-factor with the authenticator app on the phone. You are on the Director's home.

If the phone cannot open the address later: both must be on the same Wi-Fi, not a guest network, and the computer's firewall must let Docker in.

## B. Set up a batch (computer, as the Director)

4. **Batches**, then **Add course**: `Sample Course`. Then **Add batch**: `Sample Morning`.
5. **People**, then **Add person**, three times. Students also need phone `0000000000` and date of birth `17/05/1990`.

   | Name | Email | Role |
   | --- | --- | --- |
   | Sample Teacher | teacher@example.com | Teacher |
   | Sample One | one@example.com | Student |
   | Sample Two | two@example.com | Student |

   After each one, copy the invitation link, open it in a **private window**, choose a password, and close that window.
6. Open `Sample Morning`. **Add teachers**: Sample Teacher. **Add students**: Sample One and Sample Two.
7. **Edit batch**, **What students see**: it says "No, only teachers see them" and "The group's feedback and their own". Leave both.

## C. Teach (phone, as the teacher)

8. Open the address on the phone, go past the warning, and sign in as `teacher@example.com`.
9. **New activity**. Title `Phones in class`, kind `Debate`, who speaks `Groups`, highest mark `10`. **Add activity**.
10. **Groups and absences**, **Add a group**, put both students in Group A, tick Sample One as presenter, **Save**.
11. **Start**, then **Write notes**. You see Group A and a large field. Everything can be reached with one thumb, and nothing moves sideways.

## D. Without a connection (phone)

12. Turn on **airplane mode**, and check that Wi-Fi is off too. Do not reload the page.
13. For Group A write `Good teamwork, grammar mistakes` and the mark `7`. It says **No connection. The note is safe on this device and goes out by itself later.**
14. **Save and go to** the next one. It opens at once. For Sample One write `Clear opening`, and **Save and go to** again. For Sample Two write `Speak louder`, and press **Save**. The list at the bottom says **Only on this device** for all three.
15. Lock the phone for a minute and unlock it. All three notes are still there.
16. Turn airplane mode off. Within about 15 seconds the list says **Note saved** for all three.
17. Now the harder one. Airplane mode on again. Choose Sample Two, **Correct this note**: change a word, give a reason, and press **Save the correction**. A correction needs a connection, so it says **It could not be saved. Check the connection and try again.** Your words are still there. Press **Leave it as it is**.
18. Airplane mode off, **Back to the activity**. Group A, Sample One and Sample Two all say **Note saved**, and each page shows the words you wrote, once.

## E. Close the page while a note waits (phone)

19. Make a second activity: title `Short talk`, kind `Presentation`, who speaks `Each student alone`. **Start**, **Write notes**.
20. Airplane mode on. Write `Good eye contact` for Sample One. Wait for **No connection**. **Close the browser tab.**
21. Airplane mode off. Open the address again. The teacher's home sends the note by itself. Open `Short talk`: the words are there.

## F. Feedback (phone, as the teacher)

22. Open `Phones in class`, then Group A. Your note stands there as written. Did well: `Your group knew the topic.` Next step: `Explain one reason in 30 seconds.` **Approve and share**.
23. **Copy link for WhatsApp**, and send it to yourself.
24. Sample One: Did well `Your opening was clear.` **Approve and share**. Sample Two: Did well `Good ideas.` **Approve and share**.

## G. What students see (phone, in a private tab)

25. Open the link from WhatsApp. It asks you to sign in and shows nothing yet. Sign in as `one@example.com`.
26. Sample One sees the group's feedback and `Your opening was clear.`, as two different things. **No mark, no note, and nothing about Sample Two.**
27. Close the private tab, open a new one, open the link again, and sign in as `two@example.com`. Sample Two sees the group's feedback and `Good ideas.`, and not `Your opening was clear.`

## H. The Director's two choices (computer and phone)

28. Computer: **Edit batch**, **Do students see marks?** Yes, **Save what students see**. Phone: as Sample Two, press **See all your feedback**, and reload. Now `7 out of 10, for the group` is there.
29. Computer: **After a group activity, a student sees** only their own feedback, save. Phone: reload. The group's feedback is gone and `Good ideas.` stays. The link from WhatsApp now says **Page not found**.
30. Computer: put both back to the first choice, and save. Reload the phone: as in step 27.
31. Computer: the Director's home shows `Sample Morning` with the number of shared feedback, and no words from any note.

## I. A mistake (phone, as the teacher)

32. Open the note of Group A, **Correct this note**, change the mark to `8`, give a reason, save. Then **Feedback**, **Change the shared feedback**, change a word, say why, and **Approve and share**. The first note and the first feedback are still in the list.
33. As Sample Two: the feedback says **Corrected on** with the date, and not the reason.

## J. Stop (computer)

34. `npm run phone:down`. It deletes the sample database. On the phone, close the tabs.

| Result | |
| --- | --- |
| Phone and browser | |
| Date | |
| Steps that went wrong | |

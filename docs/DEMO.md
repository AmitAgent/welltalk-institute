# Demo in ten minutes

Everything in this demo is invented: the people, the marks and the words. Each page says **Sample data** at the top. It runs on this computer only.

## The day before

1. In the project folder: `npm run demo:up`. It makes its own database, `welltalk_demo`, and touches no other. The logins are in `.demo/logins.txt`, a file that git ignores.
2. `npm run demo:start`, then open <http://localhost:3100>. If your own copy of the app was started with `npm start`, stop it first. `npm run dev` may stay on.
3. **Set up the Director's two-factor once.** Sign in as the Director (Nandini), type the password again, scan the square with an authenticator app on your phone, type the 6 digits, and write down the backup codes. There is no way around it, and that is a good thing to say in the meeting.
4. Go through the ten minutes once. Then run `npm run demo:reset`, start the app again and repeat number 3, so that the demo is fresh. Delete the old entry in the authenticator app.
5. Open **three windows** and sign in before the meeting, because one browser holds one person:
   - Window 1: Nandini, the Director
   - Window 2, a private window: Kavita, the teacher
   - Window 3, another browser: Harini, a student. Make this window as narrow as a phone.
6. Close mail and chat. Do not show `.demo/logins.txt` or the terminal on a shared screen.

## The ten minutes

| Minute | Who | Page | Press | Say |
| --- | --- | --- | --- | --- |
| 0 | Nobody | | | "Today I show one circle: a student speaks, the teacher notes it, the student gets feedback, practises, and speaks again. All names are invented." |
| 1 | Nandini, Director | Overview | Nothing yet | "The Director sees first what needs attention, not a wall of numbers." |
| 2 | Nandini | Overview | **3 notes waiting for feedback more than 3 days** | "You see that students are waiting and which teacher to talk to. You do not see the notes themselves." |
| 3 | Kavita, teacher | Today | **Continue** | "One student has no note yet. In class this takes a few words on the phone." |
| 3 | Kavita | The note about Harini | Write `Spoke clearly. Good ending. Still forgets "the".`, tap **Grammar**, mark `8`, then **Save and write feedback** | "The internet can fail in the classroom. The note stays on the phone and is sent later." |
| 4 | Kavita | The feedback page that has opened | Fill in **Did well**, **Work on** and **Next step** with one sentence each, then **Approve and share** | "The note stays with the teachers. Only what Kavita approves reaches the student." |
| 5 | Harini, student | Home, load the page again | **Read your feedback: Introduce yourself to an interviewer** | "Harini opens WellTalk and sees one thing to do next, in the teacher's words." |
| 6 | Harini | My growth | Scroll slowly | "The same kind of task is compared over time. A mark, a quiz and practice are never mixed into one score." |
| 7 | Harini | Quizzes, **Small talk, five minutes** | **Start**, answer, **Hand in** | "Five questions at the start of class. The answers are shown only after the quiz has closed." |
| 8 | Kavita | Quizzes, **Past tense, first check** | Scroll to the topics and the students | "The teacher sees what to explain again, before the lesson begins." |
| 9 | Kavita | Material, **Polite requests** | Scroll | "Lesson material is written once, approved by the teacher, and is then with every student of the batch." |
| 10 | Nobody | | | "What would have to be different for one teacher to try this for four weeks?" Then open `docs/QUESTIONS-FOR-WELLTALK.md`. |

Words you can type for Harini:

- Did well: `You spoke clearly, and your last sentence was strong.`
- Work on: `"The" is still missing before "evening" and "market".`
- Next step: `Tell a friend about your day and listen only for "the".`

If there is time: Nandini, **Announcements**. A teacher writes to their own batch, the Director to everyone. WellTalk sends no message; the link is copied by hand.

## If something fails

| What happens | What to do |
| --- | --- |
| The page does not open | Look at the terminal. If it stopped, run `npm run demo:start` again. It takes less than a minute |
| "Too many tries" at sign-in | Use another student from `.demo/logins.txt`. The lock ends after 15 minutes |
| The authenticator code is refused | Wait for the next code. If it still fails, use a backup code. Check that the phone sets its time by itself |
| The data looks wrong, or was changed | `npm run demo:reset`, about 10 seconds. Everyone is signed out, and the Director sets up two-factor again. If that takes too long, go on without the Director |
| The database does not answer | Start Docker, then `npm run db:up` |
| Nothing works | Show the pictures in `docs/screenshots/demo` and tell the same story |

## What not to say

- **Not** "students use it". No real student or teacher has used WellTalk.
- **Not** "the AI writes the feedback". AI is off in this demo. It was tested only with a stand-in, never with a real provider. If someone asks: "It can suggest wording. A teacher always approves it, and it stays off for students under 18."
- **Not** "it is online". It runs on this computer. Hosting is not chosen and nothing is paid for.
- **Not** "students speak better with it". We do not know. A trial of four weeks can show whether it is easy to use.
- **Not** "it is safe for children's data". The wording for a parent's consent still needs a lawyer.
- Do not promise a date, a price, WhatsApp messages, recordings or video. None of them is built.
- Do not call the sample courses, times or people WellTalk's own.

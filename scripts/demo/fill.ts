import { randomInt, randomUUID } from "node:crypto";
import { getDatabase } from "@/db";
import { createDatabase } from "@/db/database";
import { memberships, type Role } from "@/db/schema";
import { addDays, localTime, momentAt } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import { today } from "@/lib/today";
import { buildAccess, type Access } from "@/modules/access";
import {
  createActivity,
  readActivity,
  savePeople,
  setActivityStatus,
} from "@/modules/activities";
import {
  markAnnouncementOpened,
  listAnnouncements,
  publishAnnouncement,
} from "@/modules/announcements";
import { addPlaces, createBatch, createCourse } from "@/modules/batches";
import { approveAndShare } from "@/modules/evaluations/feedback";
import { readNotes, saveNote } from "@/modules/evaluations/notes";
import {
  listOwnFeedback,
  markFeedbackOpened,
} from "@/modules/evaluations/student";
import { createFirstDirector } from "@/modules/identity/director-scripts";
import { redeemLink } from "@/modules/identity/links";
import { recordConsent } from "@/modules/people/consent";
import { createInvitation, createPerson } from "@/modules/people";
import { CURRENT_WORDING } from "@/modules/people/consent-wording";
import {
  assignTask,
  createTask,
  openTask,
  type TaskInput,
} from "@/modules/practice";
import { handInPractice, readOwnTask } from "@/modules/practice/student";
import {
  createQuiz,
  markAnswer,
  publishQuiz,
  readQuiz,
  type QuizInput,
} from "@/modules/quizzes";
import { addOral } from "@/modules/quizzes/oral";
import { addQuestion } from "@/modules/quizzes/questions";
import {
  readOwnQuiz,
  saveAnswer,
  startQuiz,
  submitQuiz,
} from "@/modules/quizzes/student";
import {
  approveVersion,
  createResource,
  publish,
  readResource,
  saveSection,
  stateOf,
} from "@/modules/resources";
import { assertDemo } from "../lib/guard";
import { demoClock } from "./clock";
import * as lessons from "./lessons";
import {
  ACTIVITIES,
  DIRECTOR,
  EVENING,
  MORNING,
  NEW,
  NO_BATCH,
  NO_CONSENT,
  TEACHERS,
  type DemoActivity,
} from "./people";

const MINUTE = 60_000;

/** Easy to read from paper, and different every time the demo is built. */
const password = () => {
  const letters = "abcdefghjkmnpqrstuvwxyz23456789";
  const part = () =>
    Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join(
      "",
    );
  return `${part()}-${part()}-${part()}`;
};
const emailOf = (name: string) =>
  `${name.split(" ")[0]!.toLowerCase()}@example.com`;
/** Never a number that somebody has. */
const PHONE = "0000000000";

/**
 * Everything goes through the services that the pages use, so the demo holds nothing that the app could not make. Only
 * the clock is earlier while they run (./clock.ts).
 */
export async function fillDemo(ownerUrl: string): Promise<string> {
  assertDemo(ownerUrl);
  const { INSTITUTE_ID: tenantId, TIME_ZONE: zone } = getEnv();
  // Taken once, before the clock moves.
  const start = today();
  const day = (daysAgo: number) => addDays(start, -daysAgo);
  const clock = await demoClock(ownerUrl);
  const at = <T>(daysAgo: number, time: string, work: () => Promise<T>) =>
    clock.at(momentAt(`${day(daysAgo)}T${time}`, zone)!, work);

  const logins = new Map<string, { email: string; password: string }>();
  const access = new Map<string, Access>();
  const remember = (id: string, name: string, role: Role) =>
    access.set(
      name,
      buildAccess({
        tenantId,
        membershipId: id,
        userId: randomUUID(),
        name,
        email: emailOf(name),
        roles: [role],
        twoFactorEnabled: true,
      }),
    );
  const as = (name: string) => access.get(name)!;
  async function accept(name: string, url: string) {
    const login = { email: emailOf(name), password: password() };
    const token = new URL(url).hash.slice(1);
    const done = await redeemLink(
      "invitation",
      token,
      login.password,
      new Headers(),
    );
    if (!done.ok) throw new Error(`The invitation of ${name}: ${done.why}`);
    logins.set(name, login);
  }

  try {
    const database = createDatabase(ownerUrl, 1);
    try {
      const link = await createFirstDirector(database, tenantId, {
        name: DIRECTOR,
        email: emailOf(DIRECTOR),
        instituteName: "WellTalk Sample",
      });
      await accept(DIRECTOR, link.url);
    } finally {
      await database.close();
    }
    const [first] = await getDatabase().withTenant(tenantId, ({ tx }) =>
      tx.select({ id: memberships.id }).from(memberships),
    );
    remember(first!.id, DIRECTOR, "director");

    // Five weeks ago: people, a course and two batches.
    const batch = await at(35, "11:00", async () => {
      const director = as(DIRECTOR);
      const add = async (
        name: string,
        role: Role,
        dateOfBirth = "1998-05-17",
      ) => {
        const child = dateOfBirth > "2009";
        const { id } = await createPerson(director, {
          name,
          email: emailOf(name),
          roles: [role],
          phone: PHONE,
          dateOfBirth,
          guardianName: child ? "Sample Parent" : "",
          guardianPhone: child ? PHONE : "",
        });
        remember(id, name, role);
        return id;
      };
      for (const name of [
        ...Object.values(TEACHERS),
        ...MORNING,
        ...EVENING,
        NEW,
      ]) {
        const role = Object.values(TEACHERS).includes(name)
          ? "teacher"
          : "student";
        const child = name === "Harini Sample";
        const id = await add(
          name,
          role,
          child ? `${Number(today().slice(0, 4)) - 16}-08-09` : undefined,
        );
        if (child) {
          await recordConsent(director, id, {
            guardianName: "Sample Parent",
            relationship: "mother",
            method: "signed_form",
            happenedOn: today(),
            wordingVersion: CURRENT_WORDING,
          });
        }
      }
      await add(
        NO_CONSENT,
        "student",
        `${Number(today().slice(0, 4)) - 15}-02-20`,
      );
      await add(NO_BATCH, "student");

      const courseId = await createCourse(director, {
        name: "Sample course: everyday English",
      });
      const make = async (
        name: string,
        teacher: string,
        students: string[],
      ) => {
        const id = await createBatch(director, {
          courseId,
          name,
          startsOn: day(34),
          endsOn: "",
        });
        await addPlaces(director, "teacher", {
          batchId: id,
          personIds: [as(teacher).membershipId],
          startsOn: day(34),
          lastDay: "",
        });
        await addPlaces(director, "student", {
          batchId: id,
          personIds: students.map((one) => as(one).membershipId),
          startsOn: day(34),
          lastDay: "",
        });
        return id;
      };
      return {
        courseId,
        morning: await make("Sample morning batch", TEACHERS.kavita, MORNING),
        evening: await make("Sample evening batch", TEACHERS.rohan, EVENING),
      };
    });
    // Links end after 7 days on the database's own clock, so these are made and used today.
    for (const name of access.keys())
      if (![DIRECTOR, NO_CONSENT, NO_BATCH].includes(name)) {
        const link = await createInvitation(
          as(DIRECTOR),
          as(name).membershipId,
        );
        await accept(name, link.url);
      }
    const teacherOf = (which: "morning" | "evening") =>
      as(which === "morning" ? TEACHERS.kavita : TEACHERS.rohan);
    const join = (name: string, daysAgo: number) =>
      at(daysAgo, "10:00", () =>
        addPlaces(as(DIRECTOR), "student", {
          batchId: batch.evening,
          personIds: [as(name).membershipId],
          startsOn: day(daysAgo),
          lastDay: "",
        }),
      );

    /** The activity on its day, and what was shared on the day after. */
    async function hold(one: DemoActivity) {
      const teacher = teacherOf(one.batch);
      const { id, shares } = await at(one.daysAgo, "18:30", async () => {
        const id = await createActivity(teacher, batch[one.batch], {
          title: one.title,
          type: one.type,
          heldOn: day(one.daysAgo),
          instructions: one.instructions,
          mode: one.groups ? "group" : "individual",
          criteria: one.criteria.join("\n"),
          maxMark: one.marks ? "10" : "",
          showMarks: one.marks ? "yes" : "no",
        });
        const { people } = await readActivity(teacher, id);
        const names = Object.keys(one.groups ?? {});
        await savePeople(teacher, id, {
          groups: names.map((name) => ({ key: name, name })),
          people: people.map((person) => ({
            id: person.id,
            group:
              names.find((name) => one.groups![name]!.includes(person.name)) ??
              null,
            presenter: false,
            // In a group activity, whoever is in no group was not there. The newcomer only listened.
            absent:
              person.name === NEW ||
              (!!one.groups &&
                !Object.values(one.groups).flat().includes(person.name)),
          })),
        });
        await setActivityStatus(teacher, id, "in_progress");
        const { targets } = await readNotes(teacher, id);
        const shares = [];
        for (const words of one.words) {
          const target = targets.find((each) => each.name === words.about)!;
          const result = await saveNote(
            teacher,
            { activityId: id, kind: target.kind, targetId: target.id },
            {
              note: words.note,
              tags: words.tags ?? [],
              mark: one.marks ? (words.mark ?? null) : null,
            },
            { base: 0, finish: true },
          );
          if (!result.ok) throw new Error(`No note about ${words.about}.`);
          if (words.feedback)
            shares.push({
              id: result.saved.evaluationId!,
              words: words.feedback,
            });
        }
        return { id, shares };
      });
      await at(one.daysAgo - 1, "09:15", async () => {
        for (const { id, words } of shares)
          await approveAndShare(teacher, id, {
            ...words,
            reason: "",
            basedOn: null,
            seen: 0,
          });
        if (one.words.every((words) => words.feedback))
          await setActivityStatus(teacher, id, "completed");
      });
    }

    const right = new Map(
      lessons.QUESTIONS.flatMap((question) =>
        question.correct === null
          ? []
          : [[question.prompt, question.choices[question.correct]!]],
      ),
    );
    type Sheet = {
      wrong: number;
      open: string;
      result: "right" | "partly";
      comment: string;
    };
    /** Opened, answered and handed in on one evening, and marked by the teacher the next morning. */
    async function quiz(
      which: "morning" | "evening",
      daysAgo: number,
      title: string,
      topic: string,
      openQuestion: "easy" | "medium",
      sheets: Record<string, Sheet>,
    ) {
      const teacher = teacherOf(which);
      const id = await at(daysAgo, "18:00", async () => {
        const opened = Date.now();
        const now = (minutes: number) => new Date(opened + minutes * MINUTE);
        const id = await createQuiz(
          teacher,
          batch[which],
          quizInput(title, topic, now(2), now(40), openQuestion),
        );
        await publishQuiz(teacher, id);
        for (const [name, sheet] of Object.entries(sheets)) {
          await startQuiz(as(name), id, now(4));
          const { attemptId, questions } = (await readOwnQuiz(
            as(name),
            id,
            now(4),
          ))!.writing!;
          let wrong = sheet.wrong;
          for (const question of questions) {
            const good = right.get(question.prompt);
            let answer: number | string = sheet.open;
            if (question.choices) {
              const place = question.choices.indexOf(good!);
              // The first ones go wrong, for as many as this sheet says.
              answer =
                wrong-- > 0 ? (place + 1) % question.choices.length : place;
            }
            await saveAnswer(
              as(name),
              attemptId,
              { questionId: question.id, answer },
              now(6),
            );
          }
          await submitQuiz(as(name), attemptId, now(8));
        }
        return id;
      });
      await at(daysAgo - 1, "09:00", async () => {
        const { students } = await readQuiz(teacher, id);
        for (const student of students)
          for (const attempt of student.attempts)
            for (const answer of attempt.answers)
              if (answer.question.kind === "short_answer" && answer.answer) {
                const sheet = sheets[student.name]!;
                await markAnswer(teacher, id, {
                  attemptId: attempt.id,
                  questionId: answer.question.id,
                  result: sheet.result,
                  comment: sheet.comment,
                  reason: "",
                  seen: 0,
                });
              }
      });
    }
    const quizInput = (
      title: string,
      topic: string,
      opens: Date,
      closes: Date,
      openQuestion: "easy" | "medium" = "easy",
    ): QuizInput => ({
      title,
      minutes: 5,
      opensAt: localTime(opens, zone),
      closesAt: localTime(closes, zone),
      sets: 1,
      parts: [
        { topic, difficulty: "easy", open: false, count: 4 },
        { topic, difficulty: openQuestion, open: true, count: 1 },
      ],
    });

    async function material(
      which: "morning" | "evening",
      lesson: typeof lessons.POLITE_LESSON,
    ) {
      const teacher = teacherOf(which);
      const { sections, ...details } = lesson;
      const id = await createResource(teacher, batch[which], details);
      for (const section of sections)
        await saveSection(teacher, id, { ...section, key: null, rev: 0 });
      const { versions } = await readResource(teacher, id);
      await approveVersion(teacher, id, stateOf(versions[0]!.sections));
      await publish(teacher, id, { withFile: false });
    }
    async function practise(
      name: string,
      taskId: string,
      answersOf: (index: number, prompt: string) => string,
    ) {
      const { rev, items } = await readOwnTask(as(name), taskId);
      await handInPractice(as(name), taskId, {
        attemptId: randomUUID(),
        rev,
        answers: Object.fromEntries(
          items.map((item, i) => [item.id, answersOf(i, item.prompt)]),
        ),
      });
    }
    /** The right answers, with these ones wrong. */
    const good =
      (task: TaskInput, ...wrong: number[]) =>
      (index: number) =>
        wrong.includes(index)
          ? "I am not sure"
          : task.items[index]!.accepted.split("\n")[0]!;
    const held = (which: "morning" | "evening", daysAgo: number) =>
      hold(
        ACTIVITIES.find(
          (one) => one.batch === which && one.daysAgo === daysAgo,
        )!,
      );

    // Then day after day.
    await held("morning", 26);
    await held("evening", 24);
    await at(22, "12:00", () => material("morning", lessons.POLITE_LESSON));
    await at(21, "12:00", async () => {
      for (const question of lessons.QUESTIONS)
        await addQuestion(teacherOf("morning"), batch.courseId, question);
    });
    await held("morning", 19);
    const sheet = (
      wrong: number,
      open: string,
      result: Sheet["result"],
      comment: string,
    ): Sheet => ({ wrong, open, result, comment });
    await quiz("morning", 18, "Past tense, first check", lessons.PAST, "easy", {
      "Aarav Sample": sheet(
        2,
        "I cook dal and watched cricket.",
        "partly",
        'Good idea. "Cooked", like "watched".',
      ),
      "Bhavna Sample": sheet(
        1,
        "I watered the plants with my sister.",
        "right",
        "",
      ),
      "Chirag Sample": sheet(
        3,
        "I go to gym.",
        "partly",
        'Last evening is over: "I went to the gym".',
      ),
      "Divya Sample": sheet(
        0,
        "I painted a small boat.",
        "right",
        "Lovely sentence.",
      ),
      "Eshan Sample": sheet(
        3,
        "I am sleeping early.",
        "partly",
        'Say "I slept early".',
      ),
      "Farah Sample": sheet(1, "I baked a lemon cake.", "right", ""),
      "Harini Sample": sheet(2, "I played chess with my uncle.", "right", ""),
    });
    await held("evening", 17);
    await at(15, "12:00", () => material("evening", lessons.PAST_LESSON));
    const [past, polite, speaking] = await at(14, "12:00", async () => {
      const kavita = teacherOf("morning");
      const make = async (task: TaskInput, opened: boolean) => {
        const id = await createTask(kavita, batch.courseId, task);
        if (opened) await openTask(kavita, id, true);
        return id;
      };
      const past = await make(lessons.PAST_PRACTICE, false);
      await assignTask(kavita, past, {
        batchId: batch.morning,
        studentId: "",
        note: "Ten minutes are enough.",
        dueOn: day(-10),
      });
      return [
        past,
        await make(lessons.POLITE_PRACTICE, true),
        await make(lessons.SPEAKING_PRACTICE, false),
      ] as const;
    });
    await at(13, "20:10", async () => {
      await practise(
        "Aarav Sample",
        past,
        good(lessons.PAST_PRACTICE, 1, 2, 4),
      );
      await practise("Chirag Sample", past, good(lessons.PAST_PRACTICE, 0, 2));
      await practise("Harini Sample", past, good(lessons.PAST_PRACTICE, 2));
    });
    await held("morning", 12);
    await held("evening", 10);
    await join(NEW, 9);
    await at(8, "20:30", async () => {
      await practise("Aarav Sample", past, good(lessons.PAST_PRACTICE, 2));
      await practise("Divya Sample", past, good(lessons.PAST_PRACTICE));
      await practise("Eshan Sample", past, good(lessons.PAST_PRACTICE, 0, 3));
      await practise("Ishaan Sample", polite, good(lessons.POLITE_PRACTICE, 2));
    });
    await quiz("evening", 7, "Polite requests", lessons.POLITE, "easy", {
      "Ishaan Sample": sheet(
        2,
        "Please could I leave early?",
        "right",
        "Short and polite.",
      ),
      "Jyoti Sample": sheet(
        1,
        "Sir I want to go early.",
        "partly",
        'Try "Could I", it is softer than "I want".',
      ),
      "Kabir Sample": sheet(
        1,
        "May I leave ten minutes early, please?",
        "right",
        "",
      ),
      "Lavanya Subramaniam Sample": sheet(
        0,
        "Would you mind if I left a little early?",
        "right",
        "Beautiful.",
      ),
      "Neha Sample": sheet(
        2,
        "Can I go early please?",
        "right",
        '"Could" would be even kinder.',
      ),
    });
    await quiz(
      "morning",
      6,
      "Past tense, second check",
      lessons.PAST,
      "medium",
      {
        "Aarav Sample": sheet(
          0,
          "I was nervous but I spoke.",
          "right",
          "And it is true!",
        ),
        "Bhavna Sample": sheet(1, "I sat in the last row.", "right", ""),
        "Chirag Sample": sheet(
          1,
          "I made a joke and everybody laughed.",
          "right",
          "",
        ),
        "Divya Sample": sheet(
          0,
          "I met Farah and we became friends.",
          "right",
          "",
        ),
        "Eshan Sample": sheet(
          2,
          "I was afraid of speak.",
          "partly",
          '"Afraid of speaking" or "afraid to speak".',
        ),
        "Farah Sample": sheet(0, "I forgot my notebook.", "right", ""),
        "Gurpreet Sample": sheet(
          2,
          "I was come late.",
          "partly",
          'Just "I came late".',
        ),
      },
    );
    await held("morning", 5);
    await at(4, "13:00", () =>
      addOral(teacherOf("morning"), batch.morning, {
        studentId: as("Gurpreet Sample").membershipId,
        topic: lessons.PAST,
        question: "What did you do on Sunday?",
        result: "right",
      }),
    );
    await at(3, "10:30", () =>
      publishAnnouncement(as(DIRECTOR), randomUUID(), {
        ...lessons.EVERYONE_NEWS,
        to: "everyone",
        lastDay: day(-10),
      }),
    );
    await held("evening", 2);
    await join(NO_CONSENT, 1);
    await at(1, "19:00", async () => {
      const kavita = teacherOf("morning");
      await publishAnnouncement(kavita, randomUUID(), {
        ...lessons.MORNING_NEWS,
        to: batch.morning,
        lastDay: day(-10),
      });
      await assignTask(kavita, speaking, {
        batchId: batch.morning,
        studentId: "",
        note: "Write what you would say, then say it aloud.",
        dueOn: day(-10),
      });
      await assignTask(teacherOf("evening"), polite, {
        batchId: batch.evening,
        studentId: "",
        note: "",
        dueOn: day(-10),
      });
      await practise(
        "Divya Sample",
        speaking,
        (index) =>
          [
            "I am good at organising. In my last job I made the weekly plan for twelve people.",
            "I would like to learn how to speak on the phone without a paper.",
          ][index]!,
      );
      // Who has read what. Aarav and Ishaan still have their newest feedback to open.
      for (const name of [...MORNING, ...EVENING]) {
        const feedback = await listOwnFeedback(as(name));
        const waits = ["Aarav Sample", "Ishaan Sample"].includes(name);
        await markFeedbackOpened(
          as(name),
          feedback.slice(waits ? 1 : 0).map((one) => one.shareId),
        );
      }
      for (const name of [
        "Divya Sample",
        "Farah Sample",
        "Kabir Sample",
        "Neha Sample",
      ])
        for (const news of await listAnnouncements(as(name)))
          await markAnnouncementOpened(as(name), news.versionId);
    });

    // Today, with nothing moved back: a quiz to take in each batch, and what comes next in class.
    const soon = new Date(Date.now() - 60 * MINUTE);
    for (const [which, topic] of [
      ["morning", lessons.SMALL_TALK],
      ["evening", lessons.PHONE_CALLS],
    ] as const) {
      const id = await createQuiz(
        teacherOf(which),
        batch[which],
        quizInput(
          `${topic}, five minutes`,
          topic,
          soon,
          // Long enough for a meeting some days from now.
          momentAt(`${day(-10)}T20:00`, zone)!,
        ),
      );
      await publishQuiz(teacherOf(which), id);
    }
    for (const [which, title, type] of [
      ["morning", "One object from home", "Public speaking"],
      ["evening", "Is tea better than coffee?", "Debate"],
    ] as const) {
      const id = await createActivity(teacherOf(which), batch[which], {
        title,
        type,
        heldOn: day(-7),
        instructions: "One minute each.",
        mode: "individual",
        criteria: "Clear voice\nContent",
        maxMark: "10",
        showMarks: "yes",
      });
      await setActivityStatus(teacherOf(which), id, "ready");
    }
  } finally {
    await clock.stop();
    await getDatabase().close();
  }

  const line = (name: string, what: string) => {
    const login = logins.get(name)!;
    return `${what.padEnd(34)}${login.email.padEnd(26)}${login.password}`;
  };
  const shown = [
    DIRECTOR,
    ...Object.values(TEACHERS),
    "Aarav Sample",
    NEW,
    "Harini Sample",
  ];
  return [
    "Invented logins for the demo. They work only with the demo database on this computer.",
    "",
    line(DIRECTOR, "Director"),
    line(TEACHERS.kavita, "Teacher, morning batch"),
    line(TEACHERS.rohan, "Teacher, evening batch"),
    line("Aarav Sample", "Student with most to see"),
    line(NEW, "Student, not enough evidence yet"),
    line("Harini Sample", "Student under 18, with consent"),
    "",
    "The other students:",
    ...[...MORNING, ...EVENING]
      .filter((name) => !shown.includes(name))
      .map((name) => line(name, name)),
    "",
    `${NO_CONSENT} cannot sign in: a parent's consent is missing. ${NO_BATCH} has not accepted the invitation.`,
    "",
  ].join("\n");
}

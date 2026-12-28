import { randomUUID } from "node:crypto";
import { globSync } from "node:fs";
import type { Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { getDatabase } from "@/db";
import { studentProfiles } from "@/db/schema";
import { localTime } from "@/lib/dates";
import { endPlace, listPlacesNow } from "@/modules/batches";
import { approveAndShare } from "@/modules/evaluations/feedback";
import { recordConsent, removeAccess, withdrawConsent } from "@/modules/people";
import { CURRENT_WORDING } from "@/modules/people/consent-wording";
import { createTask, openTask } from "@/modules/practice";
import { handInPractice, readOwnTask } from "@/modules/practice/student";
import { closeNow, createQuiz, publishQuiz } from "@/modules/quizzes";
import { addQuestion, readBankOfBatch } from "@/modules/quizzes/questions";
import { startQuiz } from "@/modules/quizzes/student";
import { addPdf, publish } from "@/modules/resources";
import { LESSON_PAGES, pdfWith } from "../pdf";
import {
  accessOf,
  addActivity,
  addBatch,
  addMaterial,
  addNote,
  addPerson,
  expect,
  setupDirector,
  signInAs,
  tenantId,
  test,
  type Login,
} from "./world";

// Rules on the server do not depend on the screen size, so playwright.config.ts runs this file once.

/** Read from the folders, so a page that is added later is tested without anyone remembering it. */
const PAGES = globSync("src/app/**/{page.tsx,route.ts}")
  .map((file) =>
    file
      .replaceAll("\\", "/")
      .replace(/^src\/app/, "")
      .replace(/\/(page\.tsx|route\.ts)$/, "")
      .replace("/(app)", ""),
  )
  .filter(
    (path) =>
      // What someone needs before they are signed in, and the component page, which a build does not have.
      !/^\/(sign-in|forgot-password|reset-password|invitation|dev|api)/.test(
        path,
      ),
  );
const fill = (path: string) =>
  (path || "/")
    .replace("[kind]", "teachers")
    .replace(/\[[^\]]+\]/g, () => randomUUID());

const look = async (page: Page, path: string) => {
  const response = await page.request.get(path, { maxRedirects: 0 });
  return `${path} ${response.status()} ${response.headers().location ?? ""}`.trim();
};
const allLook = async (page: Page, paths: string[]) => {
  const seen: string[] = [];
  for (const path of paths) seen.push(await look(page, path));
  return seen;
};

/** One student with a record of every kind, and the teacher who made them. */
async function everything() {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  const batch = await addBatch("Sample Everything", [teacher.id], [student.id]);
  const [by, who] = [
    accessOf(teacher, "teacher"),
    accessOf(student, "student"),
  ];
  const activity = await addActivity(teacher, batch, "Sample talk");
  const evaluation = await addNote(teacher, activity, student.name, "Private");
  await approveAndShare(by, evaluation, {
    didWell: "Shared words",
    workOn: "",
    nextStep: "",
    reason: "",
    basedOn: null,
    seen: 0,
  });
  const material = await addMaterial(teacher, batch, "Sample lesson", [
    { text: "Borrow", more: "Take and give back" },
  ]);
  await addPdf(by, material, {
    name: "Lesson.pdf",
    bytes: await pdfWith(LESSON_PAGES),
  });
  await publish(by, material, { withFile: true });
  const { courseId } = await readBankOfBatch(by, batch);
  const question = await addQuestion(by, courseId, {
    kind: "mcq",
    topic: "Past tense",
    difficulty: "easy",
    prompt: "Yesterday I ... tea.",
    choices: ["drink", "drank"],
    correct: 1,
    example: "",
    explanation: "",
  });
  const clock = (minutes: number) =>
    localTime(new Date(Date.now() + minutes * 60_000), "Asia/Kolkata");
  const quiz = await createQuiz(by, batch, {
    title: "Sample quiz",
    minutes: 5,
    opensAt: clock(-1),
    closesAt: clock(30),
    sets: 1,
    parts: [{ topic: "Past tense", difficulty: "easy", open: false, count: 1 }],
  });
  await publishQuiz(by, quiz);
  await startQuiz(who, quiz);
  await closeNow(by, quiz);
  const task = await createTask(by, courseId, {
    kind: "grammar",
    title: "Say it in the past",
    topic: "Past tense",
    seconds: "60",
    items: [
      {
        id: null,
        prompt: "I go home.",
        choices: [],
        correct: null,
        accepted: "I went home.",
        example: "",
        explanation: "",
      },
    ],
  });
  await openTask(by, task, true);
  const { rev, items } = await readOwnTask(who, task);
  const attempt = randomUUID();
  await handInPractice(who, task, {
    attemptId: attempt,
    rev,
    answers: { [items[0]!.id]: "I went home." },
  });
  return {
    teacher,
    student,
    batch,
    /** Addresses of this student alone. */
    own: [
      `/student/feedback/${evaluation}`,
      `/my-quizzes/${quiz}`,
      `/my-practice/${task}`,
      `/my-practice/tries/${attempt}`,
      `/learn/${material}`,
      `/learn/${material}/pdf`,
    ],
    /** Addresses for a teacher of the batch. */
    taught: [
      `/activities/${activity}`,
      `/activities/${activity}/edit`,
      `/activities/${activity}/people`,
      `/activities/${activity}/notes`,
      `/activities/${activity}/feedback/${evaluation}`,
      `/resources/${material}`,
      `/resources/${material}/pdf`,
      `/quizzes/${quiz}`,
      `/quizzes/${quiz}/students/${student.id}`,
      `/quizzes/questions/${question}`,
      `/practice/${task}`,
      `/practice/${task}/edit`,
      `/practice/tries/${attempt}`,
      `/teacher/batches/${batch}`,
      `/teacher/students/${student.id}`,
      `/teacher/students/${student.id}/growth`,
    ],
  };
}
const HOMES = [
  "/student",
  "/learn",
  "/my-quizzes",
  "/my-practice",
  "/growth",
  "/account",
];

test("every page there is asks for a sign-in", async ({ page }) => {
  expect(PAGES.length).toBeGreaterThan(50);
  for (const path of PAGES.map(fill))
    expect(await look(page, path)).toMatch(
      / 307 \/sign-in(\?next=\/feedback)?/,
    );
});

test("a changed address opens nothing of another student or another class", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const { teacher, student, batch, own, taught } = await everything();
  const open = (paths: string[]) => paths.map((path) => `${path} 200`);
  const closed = (paths: string[]) => paths.map((path) => `${path} 404`);
  const as = async (login: Login) => {
    await page.context().clearCookies();
    await signInAs(page, login);
  };
  // First the right people, or a wrong address in this test would look like a protection.
  await as(student);
  expect(await allLook(page, own)).toEqual(open(own));
  expect(await allLook(page, taught)).toEqual(closed(taught));
  await as(teacher);
  expect(await allLook(page, taught)).toEqual(open(taught));
  expect(await allLook(page, own)).toEqual(closed(own));

  const neighbour = await addPerson(["student"], "Sample Neighbour");
  const stranger = await addPerson(["teacher"], "Sample Other Teacher");
  await addBatch("Sample Next Door", [stranger.id], [neighbour.id]);
  for (const login of [
    neighbour,
    stranger,
    await addPerson(["director"], "Sample Director"),
  ]) {
    await as(login);
    expect(await allLook(page, [...own, ...taught])).toEqual(
      closed([...own, ...taught]),
    );
    // This page shows a teacher's own batch when the address names another, so its words are what counts.
    const asked = await page.request.get(`/quizzes/asked?batch=${batch}`);
    const words = await asked.text();
    expect(words).not.toContain("Sample Everything");
    expect(words).not.toContain(student.id);
    if (login === stranger) expect(words).toContain("Sample Next Door");
    else expect(asked.status()).toBe(404);
  }

  // The teacher leaves the batch while signed in.
  await as(teacher);
  const director = await setupDirector();
  const place = (await listPlacesNow(director, "teacher")).find(
    (one) => one.personId === teacher.id && one.batchId === batch,
  )!;
  await endPlace(director, "teacher", place.id);
  expect(await allLook(page, taught)).toEqual(closed(taught));
});

test("access that is removed, or consent that is withdrawn, closes every page at once", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const director = await setupDirector();
  const parent = {
    guardianName: "Sample Parent",
    relationship: "mother",
    method: "in_person",
    happenedOn: "2026-01-01",
  };
  const ways = {
    removed: (id: string) => removeAccess(director, id),
    withdrawn: async (id: string) => {
      await withdrawConsent(director, id, parent);
    },
  };
  for (const [name, end] of Object.entries(ways)) {
    const { student, own } = await everything();
    if (name === "withdrawn") {
      await getDatabase().withTenant(tenantId, ({ tx }) =>
        tx
          .update(studentProfiles)
          .set({ dateOfBirth: `${new Date().getUTCFullYear() - 15}-01-31` })
          .where(eq(studentProfiles.membershipId, student.id)),
      );
      await recordConsent(director, student.id, {
        ...parent,
        wordingVersion: CURRENT_WORDING,
      });
    }
    await page.context().clearCookies();
    await signInAs(page, student);
    const paths = [...HOMES, ...own];
    expect(await allLook(page, paths)).toEqual(
      paths.map((path) => `${path} 200`),
    );
    await end(student.id);
    expect(await allLook(page, paths), name).toEqual(
      paths.map((path) => `${path} 307 /sign-in`),
    );
  }
});

import type { Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { getDatabase } from "@/db";
import { quizAttempts } from "@/db/schema";
import {
  createQuiz,
  publishQuiz,
  readQuiz,
  type QuizInput,
} from "@/modules/quizzes";
import { addQuestion, readBankOfBatch } from "@/modules/quizzes/questions";
import { localTime } from "@/lib/dates";
import {
  accessOf,
  addBatch,
  addPerson,
  expect,
  screen,
  signInAs,
  tenantId,
  test,
  type Login,
} from "./world";

/** Not a word of these may reach a student before the quiz closes. */
const SECRET = "Softer than an order";
const EXAMPLE = "Might I borrow one";
const clock = (minutes: number) =>
  localTime(new Date(Date.now() + minutes * 60_000), "Asia/Kolkata");

/** Two choice questions and one written one, published and open. */
async function openQuiz(
  teacher: Login,
  batch: string,
  over: Partial<QuizInput> = {},
) {
  const access = accessOf(teacher, "teacher");
  const { courseId } = await readBankOfBatch(access, batch);
  const base = {
    topic: "Polite requests",
    difficulty: "easy" as const,
    example: "",
    explanation: SECRET,
  };
  for (const prompt of ["Asking a friend: ...", "Asking a guest: ..."])
    await addQuestion(access, courseId, {
      ...base,
      kind: "mcq",
      prompt,
      choices: ["Give me", "Could you"],
      correct: 1,
    });
  await addQuestion(access, courseId, {
    ...base,
    kind: "short_answer",
    prompt: "Ask for a pen.",
    choices: [],
    correct: null,
    example: EXAMPLE,
  });
  const id = await createQuiz(access, batch, {
    title: "Start of class",
    minutes: 5,
    opensAt: clock(-1),
    closesAt: clock(30),
    sets: 1,
    parts: [
      { ...base, open: false, count: 2 },
      { ...base, open: true, count: 1 },
    ],
    ...over,
  });
  await publishQuiz(access, id);
  return id;
}

/** As if the student had begun earlier: only this many seconds are left. */
const shorten = (quizId: string, seconds: number) =>
  getDatabase().withTenant(tenantId, ({ tx }) =>
    tx
      .update(quizAttempts)
      .set({ dueAt: new Date(Date.now() + seconds * 1000) })
      .where(eq(quizAttempts.quizId, quizId)),
  );

/** Everything the server sends to this page, to search it for answers. */
function listen(page: Page) {
  const bodies: Promise<string>[] = [];
  page.on("response", (response) => {
    if (
      /html|json|text\/x-component/.test(
        response.headers()["content-type"] ?? "",
      )
    )
      bodies.push(
        Promise.race([
          response.text().catch(() => ""),
          // One that the lost connection cut off never ends.
          new Promise<string>((done) => setTimeout(done, 5000, "")),
        ]),
      );
  });
  return async () => (await Promise.all(bodies)).join("\n");
}

test("a teacher writes a question, makes a quiz and publishes it", async ({
  page,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  await addBatch("Sample Morning", [teacher.id], [student.id]);
  await signInAs(page, teacher);
  await page.goto("/quizzes");
  await expect(
    page.getByRole("heading", { level: 1, name: "No quizzes yet" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "New quiz" }).click();
  await page.getByRole("link", { name: "Write a question" }).click();
  await page.getByLabel("Topic").fill("Polite requests");
  await page.getByLabel("Question", { exact: true }).fill("Which is polite?");
  await page.getByLabel("Choice 1", { exact: true }).fill("Give me");
  await page.getByLabel("Choice 2", { exact: true }).fill("Could you");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Mark the right answer.")).toBeVisible();
  await page.getByLabel("Choice 2 is right").check();
  await screen(page, "quiz-question");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL(/\/quizzes\/questions\?course=/);
  await screen(page, "quiz-bank");

  await page.goto("/quizzes/new");
  await page.getByLabel("Title").fill("Start of class");
  await page.getByLabel("Polite requests, Easy, choice: how many").fill("2");
  await page.getByRole("button", { name: "Make a draft" }).click();
  await expect(page.getByText(/the bank has 1/)).toBeVisible();
  await page.getByLabel("Polite requests, Easy, choice: how many").fill("1");
  await screen(page, "quiz-new");
  await page.getByRole("button", { name: "Make a draft" }).click();
  await page.waitForURL(/\/quizzes\/[0-9a-f]{8}-/);
  await expect(page.getByText("Could you (right)")).toBeVisible();
  await screen(page, "quiz-draft");
  await page.getByRole("button", { name: "Publish to Sample Morning" }).click();
  await expect(page.getByText("0 of 1 finished")).toBeVisible();
  await page.goto("/quizzes");
  await expect(
    page.getByRole("heading", { level: 1, name: "1 quiz open now" }),
  ).toBeVisible();
  await screen(page, "quizzes");
});

test("a student takes a quiz on a bad connection, and no answer key reaches them before it closes", async ({
  page,
  browser,
}) => {
  test.setTimeout(60_000);
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  const batch = await addBatch("Sample Noon", [teacher.id], [student.id]);
  const id = await openQuiz(teacher, batch);
  const received = listen(page);
  await signInAs(page, student);
  await page.goto("/my-quizzes");
  await page.getByRole("link", { name: "Start of class" }).click();
  await screen(page, "student-quiz-start");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByText(/^4:5\d$/)).toBeVisible();
  await page.getByLabel("Could you").first().check();
  await expect(page.getByText("Every answer is saved")).toBeVisible();

  // The connection goes away, and comes back.
  await page.context().setOffline(true);
  await page.getByLabel("Give me").last().check();
  await expect(page.getByText(/^No connection/)).toBeVisible();
  await page.getByLabel(/Ask for a pen/).fill("Could I have a pen?");
  await page.context().setOffline(false);
  await expect(page.getByText("Every answer is saved")).toBeVisible();
  await screen(page, "student-quiz");
  // Another page and back, or another device: the same answers and the same clock.
  await page.goto("/my-quizzes");
  await page.getByRole("link", { name: "Start of class" }).click();
  await expect(page.getByLabel(/Ask for a pen/)).toHaveValue(
    "Could I have a pen?",
  );
  await expect(page.getByLabel("Could you").first()).toBeChecked();
  await page.getByRole("button", { name: "Hand in" }).click();
  await expect(page.getByText(/^You are finished/)).toBeVisible();
  await screen(page, "student-quiz-done");
  // The teacher's pages are not found, and nothing received so far holds an answer.
  for (const path of [`/quizzes/${id}`, "/quizzes/questions", "/quizzes"])
    expect((await page.request.get(path)).status(), path).toBe(404);
  const all = await received();
  expect(all).toContain("Asking a guest");
  expect(all).not.toContain(SECRET);
  expect(all).not.toContain(EXAMPLE);
  expect(all).not.toMatch(/\\?"(correct|explanation|example|topic)\\?":/);

  const context = await browser.newContext({ viewport: page.viewportSize() });
  const desk = await context.newPage();
  await signInAs(desk, teacher);
  await desk.goto(`/quizzes/${id}`);
  await expect(desk.getByText("1 of 2 answers right")).toBeVisible();
  await desk.getByRole("link", { name: "Sample Student" }).click();
  await desk.getByLabel("Your mark").selectOption("right");
  await desk.getByLabel(/Words for the student/).fill("Very polite.");
  await desk.getByRole("button", { name: "Save the mark" }).click();
  await expect(desk.getByText("Right, marked by Sample Teacher")).toBeVisible();
  await screen(desk, "quiz-of-student");
  // The message would lie over the next button on a phone.
  await desk.getByRole("button", { name: "Close", exact: true }).click();
  await desk.getByRole("link", { name: "Back to the quiz" }).click();
  await expect(desk.getByText("2 of 3 answers right")).toBeVisible();
  await desk.getByRole("button", { name: "Close it now" }).click();
  await desk
    .getByRole("dialog")
    .getByRole("button", { name: "Close it now" })
    .click();
  await expect(desk.getByText("Sample Noon. Closed")).toBeVisible();
  await screen(desk, "quiz-results");
  await context.close();

  await page.reload();
  await expect(page.getByText("2 of 3 right")).toBeVisible();
  await expect(page.getByText("Right answer: Could you")).toBeVisible();
  await expect(page.getByText("Very polite.")).toBeVisible();
  await expect(page.getByText(SECRET, { exact: true }).first()).toBeVisible();
});

test("when the time is over the page stops by itself, and what was saved counts", async ({
  page,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  const batch = await addBatch("Sample Evening", [teacher.id], [student.id]);
  const id = await openQuiz(teacher, batch);
  await signInAs(page, student);
  await page.goto(`/my-quizzes/${id}`);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByLabel(/Ask for a pen/)).toBeVisible();
  await shorten(id, 6);
  await page.reload();
  // Typed in the last moments, without leaving the field.
  await page.getByLabel(/Ask for a pen/).fill("A pen, please");
  await expect(page.getByText(/^You are finished/)).toBeVisible({
    timeout: 15_000,
  });
  const quiz = await readQuiz(accessOf(teacher, "teacher"), id);
  const [attempt] = quiz.students[0]!.attempts;
  expect(attempt).toMatchObject({ finished: true, submittedAt: null });
  expect(attempt!.answers.map((one) => one.answer?.text ?? null)).toContain(
    "A pen, please",
  );
});

test("questions asked in class are recorded apart from quizzes", async ({
  page,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  await addBatch("Sample Oral", [teacher.id], [student.id]);
  await signInAs(page, teacher);
  await page.goto("/quizzes/asked");
  await page.getByLabel("Student").selectOption({ label: "Sample Student" });
  await page.getByLabel("Topic").fill("Greetings");
  await page.getByLabel("How was the answer?").selectOption("partly");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Greetings: Partly right")).toBeVisible();
  await page.getByRole("button", { name: "Strike out" }).click();
  await page.getByLabel("What was wrong?").fill("Wrong student");
  await page.getByRole("button", { name: "Strike it out" }).click();
  await expect(page.getByText("Struck out: Wrong student")).toBeVisible();
  await screen(page, "quiz-asked");
});

import { createTask, openTask } from "@/modules/practice";
import { closeNow, createQuiz, publishQuiz } from "@/modules/quizzes";
import { addQuestion, readBankOfBatch } from "@/modules/quizzes/questions";
import { readOwnQuiz, saveAnswer, startQuiz } from "@/modules/quizzes/student";
import { localTime } from "@/lib/dates";
import {
  accessOf,
  addBatch,
  addPerson,
  expect,
  screen,
  signInAs,
  test,
} from "./world";

test("a weak topic becomes a next step, and the teacher can change and remove it", async ({
  page,
  browser,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  const batch = await addBatch("Sample Growth", [teacher.id], [student.id]);
  const [by, who] = [
    accessOf(teacher, "teacher"),
    accessOf(student, "student"),
  ];
  const { courseId } = await readBankOfBatch(by, batch);
  const topic = "Past tense";
  await addQuestion(by, courseId, {
    kind: "mcq",
    topic,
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
    title: "Monday quiz",
    minutes: 5,
    opensAt: clock(-1),
    closesAt: clock(30),
    sets: 1,
    parts: [{ topic, difficulty: "easy", open: false, count: 1 }],
  });
  await publishQuiz(by, quiz);
  await startQuiz(who, quiz);
  const { attemptId, questions } = (await readOwnQuiz(who, quiz)).writing!;
  await saveAnswer(who, attemptId, { questionId: questions[0]!.id, answer: 0 });
  const task = await createTask(by, courseId, {
    kind: "grammar",
    title: "Say it in the past",
    topic,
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

  await signInAs(page, student);
  await page.goto("/growth");
  await expect(page.getByText(/^Nothing to suggest now/)).toBeVisible();
  await expect(page.getByText(/^Not enough evidence yet/)).toBeVisible();
  await closeNow(by, quiz);
  await page.reload();
  await expect(page.getByText('Go over "Past tense" again')).toBeVisible();
  await expect(
    page.getByText(/^Why: 0 of 1 answers about it were right/),
  ).toBeVisible();
  await screen(page, "growth");
  await page.getByRole("link", { name: "Practise", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Say it in the past" }),
  ).toBeVisible();

  const context = await browser.newContext({ viewport: page.viewportSize() });
  const desk = await context.newPage();
  await signInAs(desk, teacher);
  await desk.goto(`/teacher/students/${student.id}`);
  await desk.getByRole("link", { name: /^Growth/ }).click();
  await desk.getByRole("button", { name: /^Change/ }).click();
  await desk
    .getByLabel("Next step in your words")
    .fill("Tell a friend about yesterday");
  await desk.getByRole("button", { name: "Save" }).click();
  await expect(desk.getByText(/Changed by Sample Teacher/)).toBeVisible();
  await screen(desk, "growth-teacher");
  await page.goto("/growth");
  await expect(page.getByText("Tell a friend about yesterday")).toBeVisible();
  await desk.getByRole("button", { name: /^Remove/ }).click();
  await expect(desk.getByText(/Removed by Sample Teacher/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/^Nothing to suggest now/)).toBeVisible();
  // Another person's profile is not found.
  expect(
    (await page.request.get(`/teacher/students/${student.id}/growth`)).status(),
  ).toBe(404);
  await context.close();
});

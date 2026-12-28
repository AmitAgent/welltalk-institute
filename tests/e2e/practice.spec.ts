import {
  assignTask,
  createTask,
  openTask,
  type TaskInput,
} from "@/modules/practice";
import { readBankOfBatch } from "@/modules/quizzes/questions";
import { AI_PORT } from "./settings";
import {
  accessOf,
  addBatch,
  addPerson,
  expect,
  screen,
  signInAs,
  test,
  type Login,
} from "./world";

const EXAMPLE = "I get up at six and help at home.";
const speaking: TaskInput = {
  kind: "speaking",
  title: "My morning",
  topic: "Daily life",
  seconds: "60",
  items: [
    {
      id: null,
      prompt: "Tell us about your morning.",
      choices: [],
      correct: null,
      accepted: "",
      example: EXAMPLE,
      explanation: "",
    },
  ],
};
async function give(teacher: Login, batch: string) {
  const access = accessOf(teacher, "teacher");
  const { courseId } = await readBankOfBatch(access, batch);
  const id = await createTask(access, courseId, speaking);
  await openTask(access, id, true);
  return id;
}

test("a teacher writes a practice and gives it, and a student does it twice", async ({
  page,
  browser,
}) => {
  test.setTimeout(60_000);
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  await addBatch("Sample Words", [teacher.id], [student.id]);
  await signInAs(page, teacher);
  await page.goto("/practice");
  await page.getByRole("link", { name: "New practice" }).click();
  await page.getByLabel("Kind of practice").selectOption("sentence");
  await page.getByLabel("Title").fill("Polite questions");
  await page.getByLabel("Topic").fill("Polite requests");
  await page.getByLabel("Right answer 1").fill("Could I");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByText("Use a sentence of 3 to 20 words."),
  ).toBeVisible();
  await page.getByLabel("Right answer 1").fill("Could I sit here?");
  await screen(page, "practice-new");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.waitForURL(/\/practice\/[0-9a-f]{8}-/);
  await page.getByLabel("Who?").selectOption({ label: "Sample Student" });
  await page.getByLabel(/Words for the student/).fill("Before Friday.");
  await page.getByRole("button", { name: "Give this practice" }).click();
  await expect(page.getByText(/By Sample Teacher/)).toBeVisible();
  await screen(page, "practice-given");

  const context = await browser.newContext({ viewport: page.viewportSize() });
  const desk = await context.newPage();
  await signInAs(desk, student);
  await desk.goto("/my-practice");
  await screen(desk, "student-practice");
  await desk.getByRole("link", { name: "Polite questions" }).click();
  const words = desk.getByRole("group", { name: "Words 1" });
  const sentence = desk.getByRole("group", { name: "Your sentence 1" });
  await words.getByRole("button", { name: "sit" }).click();
  await words.getByRole("button", { name: "Could" }).click();
  // A reload in between loses nothing.
  await desk.reload();
  await expect(sentence.getByRole("button")).toHaveText(["sit", "Could"]);
  await screen(desk, "student-practice-sentence");
  await desk.getByRole("button", { name: "Hand in" }).click();
  await expect(
    desk.getByRole("heading", { level: 1, name: "0 of 1 right" }),
  ).toBeVisible();
  await expect(desk.getByText("Right answer: Could I sit here?")).toBeVisible();
  await desk.getByRole("link", { name: "Try again" }).click();
  await expect(sentence).toContainText("Tap the words in order");
  for (const word of ["Could", "I", "sit", "here"])
    await words.getByRole("button", { name: word, exact: true }).click();
  await desk.getByRole("button", { name: "Hand in" }).click();
  await expect(
    desk.getByRole("heading", { level: 1, name: "1 of 1 right" }),
  ).toBeVisible();
  await desk.goto("/my-practice");
  await expect(desk.getByText("Done", { exact: true })).toBeVisible();
  await context.close();

  await page.reload();
  await expect(page.getByText(/1 of 1 right/)).toBeVisible();
  await expect(page.getByText(/0 of 1 right/)).toBeVisible();
});

test("the next student in the same tab does not get what the first one wrote", async ({
  page,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const students = [
    await addPerson(["student"], "Sample First"),
    await addPerson(["student"], "Sample Second"),
  ];
  const id = await give(
    teacher,
    await addBatch(
      "Sample Shared Phone",
      [teacher.id],
      students.map((student) => student.id),
    ),
  );
  const answer = page.getByLabel(/Tell us about your morning/);
  await signInAs(page, students[0]!);
  await page.goto(`/my-practice/${id}`);
  await page.getByRole("button", { name: /^Show prompt 1/ }).click();
  await answer.fill("Only for me.");
  // The session ends without the button "Sign out", as after 7 days.
  await page.context().clearCookies();
  await signInAs(page, students[1]!);
  await page.goto(`/my-practice/${id}`);
  await page.getByRole("button", { name: /^Show prompt 1/ }).click();
  await expect(answer).toHaveValue("");
  await answer.fill("My own words are here.");
  await page.getByRole("button", { name: "Hand in" }).click();
  await expect(page.getByText(EXAMPLE)).toBeVisible();
  expect(
    await page.evaluate(() => JSON.stringify({ ...sessionStorage })),
  ).not.toContain("Only for me");
});

test("a speaking prompt works without AI", async ({ page }) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  const id = await give(
    teacher,
    await addBatch("Sample Quiet", [teacher.id], [student.id]),
  );
  await signInAs(page, student);
  await page.goto(`/my-practice/${id}`);
  await expect(page.getByText(EXAMPLE)).toHaveCount(0);
  await page.getByRole("button", { name: /^Show prompt 1/ }).click();
  await expect(page.getByText(/^0:5\d$/)).toBeVisible();
  await page
    .getByLabel(/Tell us about your morning/)
    .fill("I wake up at seven and I make tea.");
  await page.getByRole("button", { name: "Hand in" }).click();
  await expect(page.getByText(EXAMPLE)).toBeVisible();
  await expect(page.getByText(/^AI is switched off/)).toBeVisible();
  await screen(page, "student-practice-no-ai");
});

test.describe("with the mock AI", () => {
  test.use({ baseURL: `http://127.0.0.1:${AI_PORT}` });

  test("AI practice feedback is asked for by the student, and labelled", async ({
    page,
  }) => {
    const teacher = await addPerson(["teacher"], "Sample Teacher");
    const student = await addPerson(["student"], "Sample Student");
    const batch = await addBatch("Sample Loud", [teacher.id], [student.id]);
    const id = await give(teacher, batch);
    await assignTask(accessOf(teacher, "teacher"), id, {
      batchId: batch,
      studentId: "",
      dueOn: "",
      note: "",
    });
    await signInAs(page, student);
    await page.goto(`/my-practice/${id}`);
    await page.getByRole("button", { name: /^Show prompt 1/ }).click();
    await screen(page, "student-practice-prompt");
    await page
      .getByLabel(/Tell us about your morning/)
      .fill("I wake up at seven and call 0000000000.");
    await page.getByRole("button", { name: "Hand in" }).click();
    await page.getByRole("button", { name: "Show me what is sent" }).click();
    const text = page.getByRole("region", { name: "Text to send" });
    await expect(text).toContainText("I wake up at seven");
    await expect(text).not.toContainText("0000000000");
    await screen(page, "student-practice-ai-text");
    await page.getByRole("button", { name: "Send it" }).click();
    await expect(
      page.getByText("AI practice feedback", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Written by AI, not by your teacher"),
    ).toBeVisible();
    await expect(page.getByText("You sound confident.")).toHaveCount(0);
    await screen(page, "student-practice-ai");
  });
});

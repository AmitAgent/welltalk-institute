import { assignTask, createTask } from "@/modules/practice";
import { readBankOfBatch } from "@/modules/quizzes/questions";
import { approveAndShare } from "@/modules/evaluations/feedback";
import {
  accessOf,
  addActivity,
  addBatch,
  addNote,
  addPerson,
  expect,
  screen,
  signInAs,
  test,
} from "./world";

test("a student sees what to do, and opened feedback leaves the list", async ({
  page,
  browser,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  const other = await addPerson(["student"], "Sample Classmate");
  const batch = await addBatch(
    "Sample To Do",
    [teacher.id],
    [student.id, other.id],
  );
  const by = accessOf(teacher, "teacher");
  const activity = await addActivity(teacher, batch, "My first interview");
  await approveAndShare(
    by,
    await addNote(teacher, activity, student.name, "Private"),
    {
      didWell: "You greeted everyone.",
      workOn: "",
      nextStep: "Practise your first two sentences.",
      reason: "",
      basedOn: null,
      seen: 0,
    },
  );
  const { courseId } = await readBankOfBatch(by, batch);
  for (let i = 1; i <= 5; i++)
    await assignTask(
      by,
      await createTask(by, courseId, {
        kind: "speaking",
        title: `Prompt ${i}`,
        topic: "Interviews",
        seconds: "60",
        items: [
          {
            id: null,
            prompt: "Tell us about yourself.",
            choices: [],
            correct: null,
            accepted: "",
            example: "I am a careful worker.",
            explanation: "",
          },
        ],
      }),
      { batchId: batch, studentId: student.id, note: "", dueOn: "" },
    );

  await signInAs(page, student);
  // The teacher's next step stays the first thing on the page.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Practise your first two sentences.",
  );
  const list = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "To do", exact: true }) });
  await expect(list.getByRole("listitem")).toHaveCount(5);
  await screen(page, "student-to-do");
  await list.getByRole("link", { name: "See all 6" }).click();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(6);
  await screen(page, "student-to-do-all");
  await page
    .getByRole("link", { name: "Read your feedback: My first interview" })
    .click();
  await expect(page.getByText("You greeted everyone.")).toBeVisible();
  await page.getByRole("link", { name: "See all your feedback" }).click();
  await expect(
    page.getByRole("heading", { name: "Your newest feedback" }),
  ).toBeVisible();
  await expect(page.getByText("You greeted everyone.")).toBeVisible();
  await expect(page.getByText(/^Read your feedback/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Practise: / })).toHaveCount(5);

  const context = await browser.newContext({ viewport: page.viewportSize() });
  const next = await context.newPage();
  await signInAs(next, other);
  await expect(next.getByText(/^Nothing waits for you now/)).toBeVisible();
  await expect(next.getByText("My first interview")).toHaveCount(0);
  await screen(next, "student-nothing-to-do");
  await context.close();
});

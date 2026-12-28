import type { Page } from "@playwright/test";
import { setActivityStatus } from "@/modules/activities";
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

const rows = (page: Page) => page.getByRole("main").getByRole("listitem");

test("every number on the Director's overview opens the list it was counted from", async ({
  page,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const students = [
    await addPerson(["student"], "Sample One"),
    await addPerson(["student"], "Sample Two"),
  ];
  await addPerson(["student"], "Sample Without Batch");
  const name = `Sample Numbers ${teacher.id.slice(0, 6)}`;
  const batch = await addBatch(
    name,
    [teacher.id],
    students.map((student) => student.id),
  );
  const activity = await addActivity(teacher, batch, "My first interview");
  await addNote(teacher, activity, students[0]!.name, "Private words");
  await setActivityStatus(accessOf(teacher, "teacher"), activity, "completed");
  await signInAs(page, await addPerson(["director"], "Sample Director"));
  await page.goto("/director");
  await screen(page, "director-overview");

  const needs = await page
    .locator('a[href^="/director/needs/"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute("href")!));
  expect(needs).toContain("/director/needs/no-batch");
  for (const path of needs) {
    await page.goto(path);
    const title = page.getByRole("heading", { level: 1 });
    // Other tests add people meanwhile, so the number and the rows are read from the same page.
    const total = Number.parseInt((await title.textContent())!, 10);
    if (path.endsWith("late-feedback")) {
      const waiting = await rows(page)
        .getByText(/waiting$/)
        .allTextContents();
      expect(
        waiting.reduce((sum, text) => sum + Number.parseInt(text, 10), 0),
      ).toBe(total);
    } else await expect(rows(page)).toHaveCount(total);
  }

  await page.goto("/director");
  const mine = page.getByRole("listitem").filter({ hasText: name }).first();
  await expect(mine).toContainText("Activities held1");
  await expect(mine).toContainText("Feedback shared0 of 2");
  await expect(mine).toContainText("QuizzesNone");
  await mine.getByRole("link", { name }).click();
  await expect(
    page.getByRole("heading", { name: "Activities held: 1" }),
  ).toBeVisible();
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page)).toContainText("0 of 2 shared");
  expect(await page.content()).not.toContain("Private words");
  await screen(page, "director-batch");
  expect((await page.goto("/director/needs/nothing"))!.status()).toBe(404);
  await page.goto("/director/needs/no-batch");
  await screen(page, "director-need");
});

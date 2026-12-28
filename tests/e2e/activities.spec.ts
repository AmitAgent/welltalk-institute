import { addBatch, addPerson, expect, screen, signInAs, test } from "./world";

test("a teacher plans a group debate, makes groups, starts it and uses it again", async ({
  page,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const students = [];
  for (const name of ["Sample One", "Sample Two", "Sample Three"])
    students.push((await addPerson(["student"], name)).id);
  await addBatch("Sample Morning", [teacher.id], students);
  await signInAs(page, teacher);
  await page.getByRole("link", { name: "New activity" }).first().click();
  await page.waitForURL("**/activities/new");
  await expect(page.getByLabel(/Highest mark/)).toHaveValue("10");
  await page.getByLabel("Title").fill("Should phones be allowed in class?");
  await page.getByLabel("Kind of activity").fill("Debate in the garden");
  await page.getByLabel("Who speaks").selectOption("group");
  await page.getByLabel(/What you look at/).fill("Content\nFluency");
  await page.getByLabel(/Highest mark/).fill("ten");
  await page.getByRole("button", { name: "Add activity" }).click();
  await expect(page.getByText(/whole number from 1 to 100/)).toBeVisible();
  // What was typed and chosen is still there.
  await expect(page.getByLabel("Kind of activity")).toHaveValue(
    "Debate in the garden",
  );
  await expect(page.getByLabel("Who speaks")).toHaveValue("group");
  await screen(page, "activity-new");
  await page.getByLabel(/Highest mark/).fill("10");
  await page.getByRole("button", { name: "Add activity" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: /Should phones/ }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "3 students" })).toBeVisible();

  await page.getByRole("link", { name: "Groups and absences" }).click();
  await page.getByRole("button", { name: "Add a group" }).click();
  await page.getByRole("button", { name: "Add a group" }).click();
  await page.getByLabel("Group of Sample One").selectOption("Group A");
  await page.getByLabel("Group of Sample Two").selectOption("Group B");
  await page.getByLabel("Presenter: Sample One").check();
  await page.getByLabel("Absent: Sample Three").check();
  await screen(page, "activity-groups");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Group A" })).toBeVisible();
  await expect(page.getByText("Presenter", { exact: true })).toHaveCount(1);
  await expect(page.getByText("Absent", { exact: true })).toHaveCount(1);
  await screen(page, "activity-planned");

  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByRole("button", { name: "Complete" })).toBeVisible();
  await page.goto("/teacher");
  await expect(
    page.getByRole("heading", { level: 2, name: /Should phones/ }),
  ).toBeVisible();

  await page.goto("/activities");
  await expect(
    page.getByRole("heading", { name: "In progress" }),
  ).toBeVisible();
  await screen(page, "activities");
  await page.getByRole("link", { name: /Should phones/ }).click();
  await page.getByRole("link", { name: "Use it again" }).click();
  await expect(page.getByText(/^Copied from Should phones/)).toBeVisible();
  await expect(page.getByLabel(/What you look at/)).toHaveValue(
    "Content\nFluency",
  );
  await page.getByRole("button", { name: "Add activity" }).click();
  await expect(page.getByText("No group yet")).toBeVisible();

  await page.getByRole("link", { name: "Edit activity" }).click();
  await page.getByRole("button", { name: "Delete this activity" }).click();
  await screen(page, "activity-delete");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete this activity" })
    .click();
  await page.waitForURL("**/activities");
  await expect(page.getByRole("link", { name: /Should phones/ })).toHaveCount(
    1,
  );
});

test("a teacher without a batch is told why there is nothing to plan", async ({
  page,
}) => {
  await signInAs(page, await addPerson(["teacher"]));
  await page.goto("/activities");
  await expect(page.getByText("You have no batches")).toBeVisible();
  await expect(page.getByRole("link", { name: "New activity" })).toHaveCount(0);
  await screen(page, "activities-no-batch");
});

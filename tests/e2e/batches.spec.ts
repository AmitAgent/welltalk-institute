import type { Page } from "@playwright/test";
import { removeAccess } from "@/modules/people";
import { totpFrom } from "../totp";
import {
  addBatch,
  addPerson,
  expect,
  newEmail,
  PASSWORD,
  screen,
  setupDirector,
  signInAs,
  test,
} from "./world";

const asDirector = async (page: Page) =>
  signInAs(page, await addPerson(["director"], "Sample Director"));
const heading = (page: Page, name: string | RegExp) =>
  expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

test("a Director sets up a course and a batch, and moves a student", async ({
  page,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  const other = await addBatch("Sample Evening", [], []);
  await asDirector(page);
  await screen(page, "director-home");

  await page.goto("/batches/courses/new");
  await page.getByLabel("Course name").fill("Sample Speaking");
  await page.getByRole("button", { name: "Add course" }).click();
  await page.waitForURL("**/batches");
  await screen(page, "batches");

  await page.goto("/batches/new");
  await page.getByLabel("Batch name").fill("Sample Morning");
  await page.getByLabel("First day").fill("2026-06-01");
  await page
    .getByLabel("Course", { exact: true })
    .selectOption({ label: "Sample Speaking" });
  await page.getByLabel("Last day").fill("2026-05-01");
  await page.getByRole("button", { name: "Add batch" }).click();
  await expect(page.getByText(/before the first day/)).toBeVisible();
  // What was typed is still there.
  await expect(page.getByLabel("Batch name")).toHaveValue("Sample Morning");
  await expect(
    page.getByLabel("Course", { exact: true }).locator("option:checked"),
  ).toHaveText("Sample Speaking");
  await screen(page, "batch-new");
  await page.getByLabel("Last day").fill("2027-08-31");
  await page.getByRole("button", { name: "Add batch" }).click();
  await heading(page, "Sample Morning");
  await expect(page.getByText("No teachers yet")).toBeVisible();

  for (const [kind, person] of [
    ["teachers", teacher],
    ["students", student],
  ] as const) {
    await page.getByRole("link", { name: `Add ${kind}` }).click();
    await page.waitForURL(`**/${kind}/new`);
    await page.locator(`input[value="${person.id}"]`).check();
    if (kind === "students") await screen(page, "batch-add-students");
    await page.getByRole("button", { name: "Add to the batch" }).click();
    await heading(page, "Sample Morning");
  }
  await expect(page.getByRole("heading", { name: "1 student" })).toBeVisible();
  await screen(page, "batch");

  await page.getByRole("link", { name: "Sample Student" }).click();
  await page.getByLabel("Move to").selectOption(other);
  await screen(page, "batch-move");
  await page.getByRole("button", { name: "Move student" }).click();
  await page.waitForURL(`**/batches/${other}`);
  await expect(
    page.getByRole("link", { name: "Sample Student" }),
  ).toBeVisible();
  // Both batches are on the student's record.
  await page.goto(`/people/${student.id}`);
  await expect(
    page.getByRole("link", { name: "Sample Morning" }),
  ).toBeVisible();
  await expect(page.getByText("Ended", { exact: true })).toBeVisible();
  await screen(page, "person-student");
});

test("a batch is archived and restored", async ({ page }) => {
  const batch = await addBatch("Sample Batch", [], []);
  await asDirector(page);
  await page.goto(`/batches/${batch}/edit`);
  await page.getByRole("button", { name: "Archive this batch" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Nothing is deleted");
  await dialog.getByRole("button", { name: "Archive this batch" }).click();
  await page.getByRole("button", { name: "Restore this batch" }).click();
  await expect(
    page.getByRole("button", { name: "Archive this batch" }),
  ).toBeVisible();
});

test("teacher and student each see their batch, and it goes when the Director ends it", async ({
  page,
  browser,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  const batch = await addBatch("Sample Morning", [teacher.id], [student.id]);
  await signInAs(page, teacher);
  await heading(page, "You have 1 student in 1 batch");
  await screen(page, "teacher-home-batch");
  await page.getByRole("link", { name: "Sample Morning" }).click();
  await heading(page, "Sample Morning");
  await expect(page.getByText("Sample Student")).toBeVisible();
  await screen(page, "teacher-batch");

  const context = await browser.newContext({ viewport: page.viewportSize() });
  const theirs = await context.newPage();
  await signInAs(theirs, student);
  await heading(theirs, "You are in 1 batch");
  await expect(theirs.getByText(/With Sample Teacher/)).toBeVisible();
  await screen(theirs, "student-home-batch");
  await context.close();

  await removeAccess(await setupDirector(), student.id);
  await page.reload();
  await expect(page.getByText("Nobody is in this batch yet")).toBeVisible();
  expect(page.url()).toContain(batch);
});

test("a student under 18 waits for consent, and is signed out when it is withdrawn", async ({
  page,
  browser,
}) => {
  await asDirector(page);
  await page.goto("/people/new");
  await page.getByLabel("Full name").fill("Sample Child");
  await page.getByLabel("Email").fill(newEmail());
  await page.getByLabel("Student").check();
  await page.getByLabel("Phone", { exact: true }).fill("0000000003");
  await expect(page.getByLabel("Parent's name")).toHaveCount(0);
  const year = new Date().getUTCFullYear() - 15;
  await page.getByLabel("Date of birth").fill(`${year}-01-31`);
  await page.getByLabel("Parent's name").fill("Sample Parent");
  await page.getByLabel("Parent's phone").fill("12");
  await page.getByRole("button", { name: "Add person" }).click();
  await expect(page.getByText(/10 to 15 digits/)).toBeVisible();
  await page.getByLabel("Parent's phone").fill("0000000004");
  await screen(page, "person-new-under-18");
  await page.getByRole("button", { name: "Add person" }).click();
  await expect(page.getByText(/before you can invite them/)).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveCount(0);

  await page.getByRole("link", { name: "See their record" }).click();
  await expect(page.getByText("Needs a parent's consent")).toBeVisible();
  await expect(page.getByRole("button", { name: /invitation/ })).toHaveCount(0);
  await screen(page, "person-needs-consent");
  await page.getByRole("link", { name: "Record consent" }).click();
  await expect(page.getByText(/^PLACEHOLDER/)).toBeVisible();
  await page.getByLabel("Relationship").selectOption("mother");
  await page.getByLabel("How they agreed").selectOption("signed_form");
  await screen(page, "consent");
  await page.getByRole("button", { name: "Record consent" }).click();
  await page.getByRole("button", { name: "Make an invitation link" }).click();
  const url = await page
    .getByRole("textbox", { name: /Invitation link/ })
    .inputValue();

  const context = await browser.newContext({ viewport: page.viewportSize() });
  const child = await context.newPage();
  await child.goto(url);
  await child.getByLabel("New password").fill(PASSWORD);
  await child.getByRole("button", { name: "Save and sign in" }).click();
  await child.waitForURL("**/student");

  await page.getByRole("link", { name: "Withdraw" }).click();
  await page.getByLabel("Relationship").selectOption("mother");
  await page.getByLabel("How they told you").selectOption("phone_call");
  await page.getByRole("button", { name: "Withdraw consent" }).click();
  await expect(page.getByText(/^Withdrawn on/)).toBeVisible();
  await expect(page.getByText(/^Given on/)).toBeVisible();
  await screen(page, "consent-history");

  await child.reload();
  await child.waitForURL("**/sign-in");
  await context.close();
});

test("someone whose age is missing is told why they cannot sign in", async ({
  page,
}) => {
  const student = await addPerson(["student"], "Sample Student");
  await asDirector(page);
  await page.goto(`/people/${student.id}/edit`);
  await page.getByLabel("Date of birth").fill("");
  await page.getByLabel("Full name").fill("Sample Student Two");
  await screen(page, "person-edit");
  await page.getByRole("button", { name: "Save" }).click();
  await heading(page, "Sample Student Two");
  await expect(page.getByText("Needs date of birth")).toBeVisible();
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("**/sign-in");
  await page.getByLabel("Email").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/must first record your date/)).toBeVisible();
  await screen(page, "sign-in-not-ready");
});

test("a list is checked, corrected and imported", async ({ page }) => {
  await asDirector(page);
  await page.goto("/people/import");
  const email = newEmail();
  const rows = (born: string) =>
    [
      "Name\tEmail\tPhone\tDate of birth",
      `Sample Import One\t${email}\t0000000000\t${born}`,
      `Sample Import Two\t${newEmail()}\t0000000000\t`,
    ].join("\n");
  const field = page.getByLabel("Or paste the rows here");
  await field.fill(rows("31/02/1999"));
  await page.getByRole("button", { name: "Check the list" }).click();
  await expect(
    page.getByRole("heading", { name: "1 of 2 rows must be corrected" }),
  ).toBeVisible();
  await expect(
    page.getByText("Date of birth: Enter a real date."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^Add/ })).toHaveCount(0);
  await screen(page, "import-errors");

  // From a file this time. The old preview must not stay beside the new list.
  await page.getByLabel(/CSV file/).setInputFiles({
    name: "students.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(rows("25/03/1999").replaceAll("\t", ",")),
  });
  await expect(page.getByRole("heading", { name: /must be/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Check the list" }).click();
  await expect(page.getByText(/Born 25 March 1999/)).toBeVisible();
  await screen(page, "import-ready");
  await page.getByRole("button", { name: "Add 2 students" }).click();
  await expect(
    page.getByRole("heading", { name: "2 students added" }),
  ).toBeVisible();
  await page.goto("/people");
  await expect(
    page.getByRole("link", { name: "Sample Import One" }).first(),
  ).toBeVisible();
});

test("the activity log says who did what", async ({ page }) => {
  await asDirector(page);
  await page.goto("/activity");
  await expect(page.getByText("Two-factor turned on").first()).toBeVisible();
  await screen(page, "activity");
});

test("new backup codes ask for the password and a current code", async ({
  page,
}) => {
  const director = await addPerson(["director"], "Sample Director");
  await signInAs(page, director);
  await page.goto("/account");
  await page.getByLabel("Your password").fill(PASSWORD);
  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Make new backup codes" }).click();
  await expect(page.getByText(/That code is not right/)).toBeVisible();
  await screen(page, "account-backup-codes");
  await page.getByLabel("Your password").fill(PASSWORD);
  await page.getByLabel("6-digit code").fill(totpFrom(director.uri!));
  await page.getByRole("button", { name: "Make new backup codes" }).click();
  await expect(
    page.getByRole("textbox", { name: "All codes together" }),
  ).toBeVisible();
  await screen(page, "account-new-backup-codes");
});

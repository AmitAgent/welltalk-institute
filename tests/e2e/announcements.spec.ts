import { addBatch, addPerson, expect, screen, signInAs, test } from "./world";

const TEXT = "We read headlines on Friday.\n<b>Please</b> come on time.";

test("a teacher previews and publishes to a batch, and a student reads it", async ({
  page,
  browser,
  context,
}) => {
  test.setTimeout(60_000);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Reader");
  const stranger = await addPerson(["student"], "Sample Stranger");
  const batch = `Sample News ${teacher.id.slice(0, 6)}`;
  await addBatch(batch, [teacher.id], [student.id]);
  await signInAs(page, teacher);
  await page.goto("/announcements/new");
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByText("Enter a title.")).toBeVisible();
  await page.getByLabel("Title").fill("Bring a newspaper");
  await page.getByLabel("Text").fill(TEXT);
  await screen(page, "announcement-new");
  await page.getByRole("button", { name: "Preview" }).click();
  await expect(page.getByText(`${batch}: 1 student`)).toBeVisible();
  await expect(
    page.getByText(/^It appears only inside WellTalk/),
  ).toBeVisible();
  await screen(page, "announcement-preview");
  // Pressed twice in a hurry.
  await page.getByRole("button", { name: "Publish", exact: true }).dblclick();
  await page.waitForURL(/\/announcements\/[0-9a-f-]{36}$/);
  const address = page.url();
  await expect(page.getByText(/^0 of 1\./)).toBeVisible();
  await page.getByRole("button", { name: "Copy text" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    `Bring a newspaper\n\n${TEXT}`,
  );
  await screen(page, "announcement-teacher");
  await page.goto("/announcements");
  await expect(
    page.getByRole("link", { name: "Bring a newspaper" }),
  ).toHaveCount(1);

  const other = await browser.newContext({ viewport: page.viewportSize() });
  const phone = await other.newPage();
  await signInAs(phone, student);
  const row = phone
    .getByRole("listitem")
    .filter({ hasText: "Bring a newspaper" });
  await expect(row.getByText("New", { exact: true })).toBeVisible();
  await screen(phone, "announcement-home");
  await row.getByRole("link").click();
  // Plain text: a tag is shown, not used.
  await expect(phone.getByText("<b>Please</b> come on time.")).toBeVisible();
  await expect(phone.getByText(/You see how many/)).toHaveCount(0);
  await screen(phone, "announcement-read");
  await phone.goto("/student");
  await expect(row).toBeVisible();
  await expect(row.getByText("New", { exact: true })).toHaveCount(0);

  await page.goto(address);
  await expect(page.getByText(/^1 of 1\./)).toBeVisible();
  await page.getByRole("link", { name: "Correct it" }).click();
  await page.getByLabel("Title").fill("Bring two newspapers");
  await page.getByRole("button", { name: "Preview" }).click();
  await page.getByRole("button", { name: "Publish the correction" }).click();
  await expect(
    page.getByRole("heading", { name: "Earlier versions" }),
  ).toBeVisible();
  await phone.goto(address);
  await expect(
    phone.getByRole("heading", { level: 1, name: "Bring two newspapers" }),
  ).toBeVisible();
  await expect(phone.getByText("Bring a newspaper")).toHaveCount(0);

  await page.getByRole("button", { name: "Take down" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Take down" })
    .click();
  await expect(page.getByText("Taken down", { exact: true })).toBeVisible();
  expect((await phone.goto(address))!.status()).toBe(404);
  await other.clearCookies();
  await signInAs(phone, stranger);
  expect((await phone.goto(address))!.status()).toBe(404);
  await other.close();
});

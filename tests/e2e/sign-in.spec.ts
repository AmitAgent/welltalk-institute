import { randomUUID } from "node:crypto";
import { createResetLink } from "@/modules/people";
import { totpFrom } from "../totp";
import {
  addPerson,
  expect,
  fillSignIn,
  invite,
  newEmail,
  PASSWORD,
  screen,
  setupDirector,
  signInAs,
  test,
} from "./world";

test("a new Director chooses a password, must set up two-factor, and signs in with it", async ({
  page,
}) => {
  const { url, email } = await invite(["director"], "Sample Director");
  await page.goto(url);
  await expect(page.getByText(email)).toBeVisible();
  await screen(page, "invitation");
  await page.getByLabel("New password").fill("short");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await expect(page.getByText("Use at least 10 characters.")).toBeVisible();
  await page.getByLabel("New password").fill(PASSWORD);
  await page.getByRole("button", { name: "Save and sign in" }).click();

  // Nothing else opens until two-factor is on.
  await page.waitForURL("**/two-factor");
  await page.goto("/people");
  await page.waitForURL("**/two-factor");
  await screen(page, "two-factor-start");
  await page.getByLabel("Your password").fill("not my password");
  await page.getByRole("button", { name: "Start" }).click();
  await expect(page.getByText("That password is not right.")).toBeVisible();
  await page.getByLabel("Your password").fill(PASSWORD);
  await page.getByRole("button", { name: "Start" }).click();

  const uri = (await page
    .getByRole("link", { name: "Open it in the app" })
    .getAttribute("href"))!;
  expect(uri).toMatch(/^otpauth:/);
  await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
  await screen(page, "two-factor-scan");
  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Turn on two-factor" }).click();
  await expect(page.getByText(/That code is not right/)).toBeVisible();
  await page.getByLabel("6-digit code").fill(totpFrom(uri));
  await page.getByRole("button", { name: "Turn on two-factor" }).click();
  await expect(
    page.getByRole("heading", { name: /Save your backup codes/ }),
  ).toBeVisible();
  const codes = await page.getByRole("listitem").allTextContents();
  expect(codes).toHaveLength(10);
  await screen(page, "two-factor-backup-codes");
  await page.getByRole("link", { name: "I have saved them" }).click();
  await page.waitForURL("**/director");
  await screen(page, "director-home");

  await page
    .getByRole("link", { name: "Account" })
    .filter({ visible: true })
    .click();
  await page.waitForURL("**/account");
  await screen(page, "account-director");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("**/sign-in");

  await fillSignIn(page, email, PASSWORD);
  await page.waitForURL("**/sign-in/code");
  await screen(page, "code");
  await page.getByRole("button", { name: "Use a backup code" }).click();
  await screen(page, "code-backup");
  await page.getByLabel("Backup code").fill(codes[0]!);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL("**/director");
});

test("a Director adds a teacher and a student, and each lands in their own home", async ({
  page,
  browser,
}) => {
  await signInAs(page, await addPerson(["director"], "Sample Director"));
  for (const [role, home, title] of [
    ["Teacher", "teacher", "You have no batches yet"],
    ["Student", "student", "You have no feedback yet"],
  ] as const) {
    const email = newEmail();
    await page.goto("/people/new");
    await page.getByRole("button", { name: "Add person" }).click();
    await page.getByLabel("Full name").fill(`Sample ${role}`);
    await page.getByRole("button", { name: "Add person" }).click();
    await expect(page.getByText("Choose at least one role.")).toBeVisible();
    await expect(page.getByLabel("Full name")).toHaveValue(`Sample ${role}`);
    if (role === "Teacher") await screen(page, "person-new");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel(role).check();
    await page.getByRole("button", { name: "Add person" }).click();
    const link = page.getByRole("textbox", { name: /Invitation link/ });
    await expect(link).toBeVisible();
    if (role === "Teacher") await screen(page, "person-added");
    const url = await link.inputValue();

    const context = await browser.newContext({
      viewport: page.viewportSize(),
      extraHTTPHeaders: { "x-client-ip": randomUUID() },
    });
    const theirs = await context.newPage();
    await theirs.goto(url);
    await theirs.getByLabel("New password").fill(PASSWORD);
    await theirs.getByRole("button", { name: "Save and sign in" }).click();
    await theirs.waitForURL(`**/${home}`);
    await expect(
      theirs.getByRole("heading", { level: 1, name: title }),
    ).toBeVisible();
    await expect(theirs.getByRole("link", { name: "People" })).toHaveCount(0);
    await screen(theirs, `${home}-home`);
    if (role === "Student") {
      await theirs.goto("/account");
      await screen(theirs, "account-student");
    }
    await context.close();
  }
});

test("a person without an email has a record and no login", async ({
  page,
}) => {
  await signInAs(page, await addPerson(["director"], "Sample Director"));
  await page.goto("/people/new");
  await page.getByLabel("Full name").fill("Sample Student");
  await page.getByLabel("Student").check();
  await page.getByRole("button", { name: "Add person" }).click();
  await expect(page.getByText(/a record and no login/)).toBeVisible();
  await page.getByRole("link", { name: "See their record" }).click();
  await expect(page.getByText("No login")).toBeVisible();
  await screen(page, "person-no-login");
  await page.getByLabel("Email").fill(newEmail());
  await page.getByRole("button", { name: "Make an invitation link" }).click();
  await expect(
    page.getByRole("textbox", { name: /Invitation link/ }),
  ).toHaveValue(/\/invitation#/);
});

test("one person with several roles sees each home in one menu", async ({
  page,
}) => {
  await signInAs(
    page,
    await addPerson(["teacher", "student"], "Sample Teacher"),
  );
  expect(new URL(page.url()).pathname).toBe("/teacher");
  const menu = page.getByRole("navigation", { name: "Main" });
  await menu.getByRole("link", { name: /Student/ }).click();
  await page.waitForURL("**/student");
  await screen(page, "several-roles");
});

test("forgot password says honestly that no email is sent", async ({
  page,
}) => {
  await page.goto("/sign-in");
  await screen(page, "sign-in");
  await page.getByRole("link", { name: "Forgot your password?" }).click();
  await expect(page.getByText(/cannot send emails yet/)).toBeVisible();
  await screen(page, "forgot-password");
});

test("a reset link sets a new password and signs the person out elsewhere", async ({
  page,
  browser,
}) => {
  const student = await addPerson(["student"], "Sample Student");
  await signInAs(page, student);

  const context = await browser.newContext({ viewport: page.viewportSize() });
  const director = await context.newPage();
  await signInAs(director, await addPerson(["director"], "Sample Director"));
  await director.goto(`/people/${student.id}`);
  await screen(director, "person");
  await director.getByRole("button", { name: "Make a reset link" }).click();
  const url = await director
    .getByRole("textbox", { name: /Reset link/ })
    .inputValue();
  await screen(director, "person-reset-link");
  await context.close();

  const phone = await browser.newContext({ viewport: page.viewportSize() });
  const reset = await phone.newPage();
  await reset.goto(url);
  await expect(reset.getByText(/signs you out/)).toBeVisible();
  await screen(reset, "reset-password");
  await reset.getByLabel("New password").fill("another sample password");
  await reset.getByRole("button", { name: "Save and sign in" }).click();
  await reset.waitForURL("**/student");
  await phone.close();

  await page.reload();
  await page.waitForURL("**/sign-in");
  await expect(page.getByText("You have been signed out.")).toBeVisible();
  await screen(page, "signed-out");
  await fillSignIn(page, student.email, PASSWORD);
  await expect(page.getByText(/do not match/)).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue(student.email);
  await screen(page, "sign-in-wrong");
});

test("changing the password keeps this device signed in", async ({ page }) => {
  await signInAs(page, await addPerson(["student"]));
  await page.goto("/account");
  await page.getByLabel("Current password").fill("not my password");
  await page.getByLabel("New password").fill("another sample password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(
    page.getByText("That is not your current password."),
  ).toBeVisible();
  await page.getByLabel("Current password").fill(PASSWORD);
  await page.getByLabel("New password").fill("another sample password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText(/Password changed/)).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
});

test("the list of people, and removing access, on every screen size", async ({
  page,
}) => {
  const student = await addPerson(
    ["student"],
    `Sample Student ${randomUUID()}`,
  );
  await signInAs(page, await addPerson(["director"], "Sample Director"));
  await page.goto("/people");
  await expect(page.getByRole("link", { name: student.name })).toBeVisible();
  await screen(page, "people");
  await page.goto(`/people/${student.id}`);
  await page.getByRole("button", { name: "Remove access" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await screen(page, "remove-access");
  await dialog.getByRole("button", { name: "Remove access" }).click();
  await expect(page.getByText("Access removed")).toBeVisible();
  await expect(dialog).toBeHidden();
  await screen(page, "person-removed");
  await page.getByRole("button", { name: "Give access again" }).click();
  await expect(page.getByText("Can sign in")).toBeVisible();
});

test("used, cancelled and unknown links each say what to do", async ({
  page,
}) => {
  const student = await invite(["student"]);
  const token = new URL(student.url).hash;
  await page.goto(student.url);
  await page.getByLabel("New password").fill(PASSWORD);
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await page.waitForURL("**/student");
  await page.goto(student.url);
  await expect(
    page.getByRole("heading", { name: "This link was already used" }),
  ).toBeVisible();
  await screen(page, "link-used");
  await page.goto(`/invitation${token.slice(0, -4)}AAAA`);
  await expect(
    page.getByRole("heading", { name: "This link does not work" }),
  ).toBeVisible();

  const person = await addPerson(["student"]);
  const reset = await createResetLink(await setupDirector(), person.id);
  await createResetLink(await setupDirector(), person.id);
  await page.goto(reset.url);
  await expect(
    page.getByRole("heading", { name: "This link was cancelled" }),
  ).toBeVisible();
});

import { readActivity, setActivityStatus } from "@/modules/activities";
import { readNotes } from "@/modules/evaluations/notes";
import type { Page } from "@playwright/test";
import {
  accessOf,
  addActivity,
  addBatch,
  addPerson,
  expect,
  screen,
  signInAs,
  test,
} from "./world";

const NOTE = "Content good, grammar mistakes, expression needs improvement";
const noteField = (page: Page) => page.getByLabel(/What did you notice/);
const onDevice = (page: Page) =>
  page.evaluate(
    () =>
      Object.keys(localStorage).filter((key) => key.startsWith("welltalk-"))
        .length,
  );

/** A teacher with a batch of three and an activity that has started. */
async function started(mode: "individual" | "group" = "individual") {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const students = [];
  for (const name of ["Sample One", "Sample Two", "Sample Three"])
    students.push((await addPerson(["student"], name)).id);
  const batchId = await addBatch("Sample Morning", [teacher.id], students);
  const activityId = await addActivity(
    teacher,
    batchId,
    "Phones in class",
    mode,
  );
  const access = accessOf(teacher, "teacher");
  await setActivityStatus(access, activityId, "in_progress");
  /** What the server has for this person. */
  const saved = async (name: string) =>
    (await readNotes(access, activityId)).targets.find((t) => t.name === name)!
      .saved;
  return { teacher, access, activityId, saved };
}

test("a teacher writes notes one after another, then approves and shares feedback by hand", async ({
  page,
}) => {
  const { teacher, access, activityId, saved } = await started();
  await signInAs(page, teacher);
  await screen(page, "teacher-home-notes");
  await page.getByRole("link", { name: "Write notes" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Sample One" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save and go to Sample" }).click();
  await expect(page.getByText("Write a note, tap a word")).toBeVisible();
  await noteField(page).fill(NOTE);
  await page.getByRole("button", { name: "Grammar" }).click();
  await page.getByLabel(/Mark out of 10/).fill("12");
  await expect(page.getByText("A whole number from 0 to 10.")).toBeVisible();
  await page.getByLabel(/Mark out of 10/).fill("7");
  await page.getByRole("button", { name: "One less" }).click();
  await expect(page.getByLabel(/Mark out of 10/)).toHaveValue("6");
  // It saves by itself, before anything is pressed.
  await expect
    .poll(() => saved("Sample One"))
    .toMatchObject({ note: NOTE, tags: ["Grammar"], mark: 6, version: 0 });
  await expect(page.getByText(/^Saved\./)).toBeVisible();
  await screen(page, "note");
  await page.getByRole("button", { name: /Save and go to/ }).click();

  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(
    "Sample One",
  );
  await expect(noteField(page)).toHaveValue("");
  await expect.poll(() => saved("Sample One")).toMatchObject({ version: 1 });
  await expect.poll(() => onDevice(page)).toBe(0);
  await page.getByRole("button", { name: "Fluency" }).click();
  await page.getByRole("button", { name: "Save and write feedback" }).click();
  await page.waitForURL("**/feedback/*");

  await page.goto(`/activities/${activityId}`);
  await expect(page.getByText("2 of 3 notes written")).toBeVisible();
  await screen(page, "activity-notes");
  await page.getByRole("link", { name: "Sample One" }).click();
  await expect(page.getByText(NOTE)).toBeVisible();
  await page.getByRole("button", { name: "Approve and share" }).click();
  await expect(
    page.getByText("Write at least one of the three."),
  ).toBeVisible();
  await page.getByLabel(/Did well/).fill("Your content was good.");
  await page.getByLabel(/Work on/).fill("Check your grammar.");
  await page.getByRole("button", { name: "Save as a draft" }).click();
  await expect(
    page.getByRole("heading", { name: "Draft. Students cannot see it" }),
  ).toBeVisible();
  await page.getByLabel(/Next step/).fill("Say it again in three sentences.");
  await screen(page, "feedback-draft");
  await page.getByRole("button", { name: "Approve and share" }).click();
  await expect(page.getByText("Approved by Sample Teacher.")).toBeVisible();
  await screen(page, "feedback-shared");

  // Afterwards a change needs a reason, and every version stays in view.
  await page
    .getByRole("button", { name: "Change the shared feedback" })
    .click();
  await page.getByLabel(/Work on/).fill("Check your verbs.");
  await page.getByLabel(/Why are you changing/).fill(" ");
  await page.getByRole("button", { name: "Approve and share" }).click();
  await expect(page.getByText("Say why you are changing it.")).toBeVisible();
  await page.getByLabel(/Why are you changing/).fill("More exact");
  await page.getByRole("button", { name: "Approve and share" }).click();
  await expect(page.getByText("Version 3")).toBeVisible();
  await expect(page.getByText("Reason: More exact")).toBeVisible();
  const { targets } = await readActivity(access, activityId);
  expect(targets.filter((t) => t.state?.shared)).toHaveLength(1);
});

test("a correction keeps the original beside it", async ({ page }) => {
  const { teacher, activityId, saved } = await started();
  await signInAs(page, teacher);
  await page.goto(`/activities/${activityId}/notes`);
  await noteField(page).fill("Wrong student");
  await page.getByRole("button", { name: "Save and write feedback" }).click();
  await page.waitForURL("**/feedback/*");
  await page.getByRole("link", { name: "Open the note" }).click();
  await page.getByRole("button", { name: "Correct this note" }).click();
  await noteField(page).fill(NOTE);
  await page.getByLabel(/Why are you correcting/).fill(" ");
  await page.getByRole("button", { name: "Save the correction" }).click();
  await expect(page.getByText("Say why you are correcting it.")).toBeVisible();
  await page.getByLabel(/Why are you correcting/).fill("Mixed up two students");
  await screen(page, "note-correction");
  await page.getByRole("button", { name: "Save the correction" }).click();
  await expect(page.getByRole("link", { name: "Feedback" })).toBeVisible();
  expect(await saved("Sample One")).toMatchObject({ version: 2, note: NOTE });
  await page.getByRole("link", { name: "Feedback" }).click();
  await expect(page.getByText("Wrong student")).toBeVisible();
  await expect(page.getByText("Reason: Mixed up two students")).toBeVisible();
});

test("notes survive a lost connection and a closed page, and are sent when it is back", async ({
  page,
  context,
}) => {
  const { teacher, activityId, saved } = await started();
  await signInAs(page, teacher);
  await page.goto(`/activities/${activityId}/notes`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Sample One",
  );
  await context.setOffline(true);
  await noteField(page).fill(NOTE);
  await expect(page.getByText(/^No connection/)).toBeVisible();
  await screen(page, "note-offline");
  // Going on to the next student needs no connection.
  await page.getByRole("button", { name: /Save and go to/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(
    "Sample One",
  );
  await noteField(page).fill("Clear voice");
  await expect.poll(() => onDevice(page)).toBe(2);
  expect(await saved("Sample One")).toMatchObject({ revision: 0 });

  // As if the phone had been closed: a new page, with only what the device kept.
  await page.close();
  await context.setOffline(false);
  const later = await context.newPage();
  await later.goto("/teacher");
  await expect
    .poll(() => saved("Sample One"))
    .toMatchObject({ note: NOTE, version: 1 });
  await expect.poll(() => onDevice(later)).toBe(0);
});

test("a note written on two devices shows both and overwrites neither", async ({
  page,
  browser,
}) => {
  const { teacher, activityId, saved } = await started();
  await signInAs(page, teacher);
  const other = await browser.newContext();
  const tablet = await other.newPage();
  await signInAs(tablet, teacher);
  for (const device of [page, tablet])
    await device.goto(`/activities/${activityId}/notes`);
  await noteField(tablet).fill("From the tablet");
  await expect.poll(() => saved("Sample One")).toMatchObject({ revision: 1 });
  await noteField(page).fill("From the phone");
  await expect(
    page.getByRole("heading", { name: /changed on another device/ }),
  ).toBeVisible();
  await expect(page.getByText("From the tablet")).toBeVisible();
  await expect(page.getByText("From the phone")).toBeVisible();
  await screen(page, "note-conflict");
  expect(await saved("Sample One")).toMatchObject({ note: "From the tablet" });
  await page.getByRole("button", { name: "Use this device's note" }).click();
  await expect
    .poll(() => saved("Sample One"))
    .toMatchObject({ note: "From the phone", revision: 2 });

  // The tablet finishes on its old words: again both are shown, and the other one can be taken.
  await tablet.getByRole("button", { name: /Save and go to/ }).click();
  await tablet.goto("/teacher");
  await tablet.goto(`/activities/${activityId}/notes`);
  await expect(
    tablet.getByRole("heading", { name: /changed on another device/ }),
  ).toBeVisible();
  await tablet.getByRole("button", { name: "Use the other note" }).click();
  await expect(noteField(tablet)).toHaveValue("From the phone");
  await other.close();
});

test("signing out warns about unsent notes and removes them from the device", async ({
  page,
  context,
}) => {
  const { teacher, activityId } = await started();
  await signInAs(page, teacher);
  await page.goto(`/activities/${activityId}/notes`);
  // Only saving fails, as when the server cannot be reached for a while.
  const block = (url: URL) => url.pathname.endsWith("/notes");
  await context.route(block, (route) =>
    route.request().method() === "POST" ? route.abort() : route.fallback(),
  );
  await noteField(page).fill("Private words");
  await expect(page.getByText(/^No connection/)).toBeVisible();
  await context.route(
    (url) => /\/(teacher|account)$/.test(url.pathname),
    (route) =>
      route.request().method() === "POST" &&
      route.request().postData()?.includes("Private words")
        ? route.abort()
        : route.fallback(),
  );
  await page.goto("/teacher");
  await expect(page.getByText("1 note only on this device")).toBeVisible();
  await expect(page.getByText(/Deleted from this device on \d/)).toBeVisible();
  await screen(page, "teacher-home-unsent");
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("heading", { name: "1 note not saved in WellTalk yet" }),
  ).toBeVisible();
  expect(await onDevice(page)).toBe(1);
  await page.getByRole("button", { name: "Delete and sign out" }).click();
  await page.waitForURL("**/sign-in");
  expect(await onDevice(page)).toBe(0);
});

test("a note that could not be sent for 7 days is deleted from the device, and the teacher is told", async ({
  page,
}) => {
  const { teacher, activityId } = await started();
  await signInAs(page, teacher);
  await page.goto(`/activities/${activityId}/notes`);
  await page.context().setOffline(true);
  await page.getByLabel(/What did you notice/).fill("Only here");
  await expect(page.getByText(/No connection/)).toBeVisible();
  await page.goto("about:blank").catch(() => {});
  // Made older as the next page opens. Earlier, the page that is closing could still save the note with today's date.
  await page.addInitScript(() => {
    if (window.location.protocol === "about:") return;
    for (const key of Object.keys(localStorage))
      if (key.startsWith("welltalk-note:")) {
        const note = JSON.parse(localStorage.getItem(key)!);
        note.since -= 7 * 86_400_000;
        localStorage.setItem(key, JSON.stringify(note));
      }
  });
  await page.context().setOffline(false);
  await page.goto("/teacher");
  await expect(page.getByText("1 note deleted from this device")).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "Only here",
  );
});

test("someone else on the same device never sees the first person's unsent note", async ({
  page,
}) => {
  const { teacher } = await started();
  await signInAs(page, teacher);
  await page.evaluate(() =>
    localStorage.setItem(
      "welltalk-note:someone-else:a:person:b",
      JSON.stringify({ value: { note: "Private words" } }),
    ),
  );
  await page.reload();
  await expect.poll(() => onDevice(page)).toBe(0);
});

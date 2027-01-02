import { randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { AI_PORT, PORT } from "./settings";
import { addPerson, expect, screen, signInAs, test, type Login } from "./world";

/** The eight steps of VISION.md section 9, Phase 1, through the screens only. */
const NOTE = "Content good, grammar mistakes, expression needs improvement";
const TITLE = "Should phones be allowed in class?";

/** Everyone uses their own device. */
async function device(browser: Browser, page: Page, port: number, who: Login) {
  const context = await browser.newContext({
    viewport: page.viewportSize(),
    baseURL: `http://127.0.0.1:${port}`,
  });
  const own = await context.newPage();
  await signInAs(own, who);
  return own;
}

for (const [name, port, ai] of [
  ["with AI off", PORT, false],
  ["with the mock AI", AI_PORT, true],
] as const)
  test(`the whole teacher feedback loop, ${name}`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(90_000);
    const mark = `${ai ? "ai" : "hand"}`;
    const director = await addPerson(["director"], "Sample Director");
    // Other tests add people at the same time, so these names are only theirs.
    const own = randomUUID().slice(0, 4);
    const teacher = await addPerson(["teacher"], `Sample Teacher ${own}`);
    const one = await addPerson(["student"], `Sample One ${own}`);
    const two = await addPerson(["student"], `Sample Two ${own}`);

    // 1. The Director creates a batch and assigns the teacher and the students.
    const office = await device(browser, page, port, director);
    await office.goto("/batches/courses/new");
    const course = `Sample Course ${own}`;
    await office.getByLabel("Course name").fill(course);
    await office.getByRole("button", { name: "Add course" }).click();
    await office.waitForURL(/\/batches(\/courses\/[0-9a-f-]+)?$/);
    await office.goto("/batches/new");
    await office
      .getByLabel("Course", { exact: true })
      .selectOption({ label: course });
    const batch = `Sample Morning ${own}`;
    await office.getByLabel("Batch name").fill(batch);
    await office.getByRole("button", { name: "Add batch" }).click();
    await office.waitForURL(/\/batches\/[0-9a-f]{8}-/);
    const batchUrl = office.url();
    for (const [kind, people] of [
      ["teachers", [teacher]],
      ["students", [one, two]],
    ] as const) {
      await office.goto(`${batchUrl}/${kind}/new`);
      for (const person of people)
        await office.getByRole("checkbox", { name: person.name }).check();
      await office.getByRole("button", { name: "Add to the batch" }).click();
      await office.waitForURL(batchUrl);
    }

    // 2. The teacher creates a speaking activity, in their own words.
    const desk = await device(browser, page, port, teacher);
    await desk.getByRole("link", { name: "New activity" }).first().click();
    await desk.getByLabel("Title").fill(TITLE);
    await desk.getByLabel("Kind of activity").fill("Debate");
    await desk.getByLabel("Who speaks").selectOption("group");
    await desk.getByRole("button", { name: "Add activity" }).click();

    // 3. Who took part, in which group, and who presented.
    await desk.getByRole("link", { name: "Groups and absences" }).click();
    await desk.getByRole("button", { name: "Add a group" }).click();
    for (const person of [one, two])
      await desk.getByLabel(`Group of ${person.name}`).selectOption("Group A");
    await desk.getByLabel(`Presenter: ${one.name}`).check();
    await desk.getByRole("button", { name: "Save" }).click();
    await desk.getByRole("button", { name: "Start" }).click();
    const activityUrl = desk.url();

    // 4. A short observation and a mark for the group, then a note for one member.
    await desk.getByRole("link", { name: "Write notes" }).click();
    await expect(
      desk.getByRole("heading", { level: 1, name: "Group A" }),
    ).toBeVisible();
    await desk.getByLabel(/What did you notice/).fill(NOTE);
    await desk.getByLabel(/Mark out of 10/).fill("7");
    await desk.getByRole("button", { name: /^Save and go to/ }).click();
    await expect(
      desk.getByRole("heading", { level: 1, name: one.name }),
    ).toBeVisible();
    await desk.getByLabel(/What did you notice/).fill("Clear opening");
    await desk.getByRole("button", { name: /^Save and go to/ }).click();
    await desk.getByRole("link", { name: "Back to the activity" }).click();
    await desk.getByRole("link", { name: "Group A", exact: true }).click();
    await expect(desk.getByText(NOTE)).toBeVisible();

    // 5. AI drafts the feedback, or the teacher writes it.
    if (ai) {
      await desk
        .getByRole("button", { name: "Draft from the note with AI" })
        .click();
      await expect(desk.getByText("This text goes to the AI")).toBeVisible();
      await desk
        .getByRole("button", { name: "Send this text to the AI" })
        .click();
      await expect(desk.getByText("Student cannot see this yet")).toBeVisible();
      await desk.getByRole("button", { name: "Edit" }).click();
    }
    const phone = await device(browser, page, port, one);
    await expect(phone.getByText("No feedback yet")).toBeVisible();

    // 6. The teacher changes the words and approves them.
    await desk.getByLabel(/Did well/).fill("Your group knew the topic.");
    await desk
      .getByLabel(/Next step/)
      .fill("Explain one reason in 30 seconds.");
    await desk.getByRole("button", { name: "Approve and share" }).click();
    await expect(desk.getByText(`Approved by ${teacher.name}.`)).toBeVisible();
    const link = await desk
      .getByRole("textbox", { name: /Link for the members/ })
      .inputValue();
    await desk.getByRole("link", { name: `Next: ${one.name}` }).click();
    await expect(desk.getByText("Clear opening")).toBeVisible();
    await desk.getByLabel(/Did well/).fill("Your opening was clear.");
    await desk.getByRole("button", { name: "Approve and share" }).click();
    await expect(desk.getByText(`Approved by ${teacher.name}.`)).toBeVisible();

    // 7. Each student sees what was approved for them, and nothing else.
    await phone.reload();
    await expect(
      phone.getByRole("heading", {
        level: 1,
        name: "Explain one reason in 30 seconds.",
      }),
    ).toBeVisible();
    await expect(phone.getByText("For you", { exact: true })).toBeVisible();
    await expect(
      phone.getByText("For your whole group, Group A"),
    ).toBeVisible();
    // Marks stay hidden until the Director switches them on for the batch.
    await expect(phone.getByText(/out of 10/)).toHaveCount(0);
    await office.goto(`${batchUrl}/edit`);
    await office.getByLabel("Do students see marks?").selectOption("yes");
    await screen(office, "batch-student-view");
    await office
      .getByRole("button", { name: "Save what students see" })
      .click();
    await office.waitForURL(batchUrl);
    await phone.reload();
    await expect(phone.getByText("7 out of 10, for the group")).toBeVisible();
    await expect(phone.getByText("Wording helped by AI.")).toHaveCount(
      ai ? 1 : 0,
    );
    await screen(phone, `student-home-${mark}`);
    // Not the note as the teacher wrote it, nor the point that the mock invented.
    for (const never of [NOTE, "Clear opening", "eye contact"])
      expect(await phone.content()).not.toContain(never);
    // The link works only after the right person has signed in.
    const other = await browser.newContext({ viewport: page.viewportSize() });
    const shared = await other.newPage();
    await shared.goto(link);
    await expect(
      shared.getByText("Sign in to read your feedback."),
    ).toBeVisible();
    await shared.getByLabel("Email").fill(two.email);
    await shared
      .getByLabel("Password", { exact: true })
      .fill("a long sample password");
    await shared.getByRole("button", { name: "Sign in" }).click();
    await expect(shared.getByText("Your group knew the topic.")).toBeVisible();
    await screen(shared, `student-feedback-${mark}`);
    expect(await shared.content()).not.toMatch(
      /opening was clear|Clear opening|eye contact/,
    );

    // The Director can show only each student's own feedback. The teacher is told, and it can be undone.
    for (const [choice, panels] of [
      ["own", 0],
      ["both", 1],
    ] as const) {
      await office.goto(`${batchUrl}/edit`);
      await office
        .getByLabel("After a group activity, a student sees")
        .selectOption(choice);
      await office
        .getByRole("button", { name: "Save what students see" })
        .click();
      await office.waitForURL(batchUrl);
      await phone.reload();
      await expect(phone.getByText("For you", { exact: true })).toBeVisible();
      await expect(
        phone.getByText("For your whole group, Group A"),
      ).toHaveCount(panels);
      await desk.goto(activityUrl);
      await desk.getByRole("link", { name: "Group A", exact: true }).click();
      await expect(
        desk.getByText("Students do not see this feedback now."),
      ).toHaveCount(1 - panels);
      await expect(
        desk.getByRole("textbox", { name: /Link for the members/ }),
      ).toHaveCount(panels);
    }

    // 8. The teacher comes back to the original note and the history.
    await desk.goto("/teacher");
    await desk.getByRole("link", { name: batch }).last().click();
    await desk.getByRole("link", { name: one.name }).click();
    await expect(desk.getByText(NOTE)).toBeVisible();
    await expect(desk.getByText("Clear opening")).toBeVisible();
    await expect(
      desk.getByRole("heading", { name: "About the whole group, Group A" }),
    ).toBeVisible();
    await screen(desk, `student-history-${mark}`);

    // And the Director sees the progress, without the note.
    await desk.goto(activityUrl);
    await desk.getByRole("button", { name: "Complete" }).click();
    await office.goto("/director");
    await expect(
      office.getByRole("listitem").filter({ hasText: batch }).first(),
    ).toContainText("1 of 1 shared");
    expect(await office.content()).not.toContain("expression needs");
    await screen(office, `director-home-${mark}`);
    for (const each of [office, desk, phone, shared])
      await each.context().close();
  });

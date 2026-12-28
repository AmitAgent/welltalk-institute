import type { Page } from "@playwright/test";
import { AI_PORT } from "./settings";
import {
  addActivity,
  addBatch,
  addChild,
  addNote,
  addPerson,
  expect,
  screen,
  signInAs,
  test,
} from "./world";

const NOTE = "Content good, grammar mistakes, expression needs improvement";

async function noted() {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample One");
  const batchId = await addBatch("Sample Morning", [teacher.id], [student.id]);
  const activityId = await addActivity(teacher, batchId, "Phones in class");
  const id = await addNote(teacher, activityId, "Sample One", NOTE, 7);
  return { teacher, path: `/activities/${activityId}/feedback/${id}` };
}
const ASK = "Draft from the note with AI";
const SEND = "Send this text to the AI";
/** Looks at the text and agrees to it. */
async function askAi(page: Page) {
  await page.getByRole("button", { name: ASK }).click();
  await page.getByRole("button", { name: SEND }).click();
}

test("with AI off nothing about AI is offered", async ({ page }) => {
  const { teacher, path } = await noted();
  await signInAs(page, teacher);
  await page.goto(path);
  await expect(page.getByLabel(/Did well/)).toBeVisible();
  await expect(page.getByText(/\bAI\b/)).toHaveCount(0);
});

test.describe("with the mock AI", () => {
  test.use({ baseURL: `http://127.0.0.1:${AI_PORT}` });

  test("a teacher checks the draft and its sources, edits it and shares it", async ({
    page,
  }) => {
    const { teacher, path } = await noted();
    await signInAs(page, teacher);
    await page.goto(path);
    await screen(page, "feedback-ask-ai");
    await page.getByRole("button", { name: ASK }).click();
    await expect(page.getByText("the check is not perfect")).toBeVisible();
    const words = page.getByRole("group", { name: "Words to send" });
    await words.getByRole("button", { name: "Content" }).click();
    const hidden = words.getByRole("button", { name: "[Hidden 1]" });
    await expect(hidden).toHaveAttribute("aria-pressed", "true");
    await screen(page, "feedback-ai-check");
    await hidden.click();
    await expect(words.getByRole("button", { name: "Content" })).toBeVisible();
    await page.getByRole("button", { name: SEND }).click();
    await expect(
      page.getByRole("heading", { name: "Check before sending" }),
    ).toBeVisible();
    await expect(page.getByText("Student cannot see this yet")).toBeVisible();
    await expect(page.getByText("It is not in your note.")).toBeVisible();
    await screen(page, "feedback-ai-draft");
    await page.getByRole("button", { name: "Edit" }).click();
    await page.getByLabel(/Work on/).fill("Check your grammar.");
    await page.getByRole("button", { name: "Approve and share" }).click();
    await expect(page.getByText("Wording helped by AI.")).toBeVisible();
  });

  test("a teacher rejects a draft, or writes their own instead", async ({
    page,
  }) => {
    const { teacher, path } = await noted();
    await signInAs(page, teacher);
    await page.goto(path);
    await askAi(page);
    await page.getByRole("button", { name: "Reject draft" }).click();
    await expect(page.getByText("Rejected", { exact: true })).toBeVisible();
    await askAi(page);
    await page.getByRole("button", { name: "Write my own" }).click();
    await expect(page.getByLabel(/Did well/)).toHaveValue("");
    await page.getByLabel(/Did well/).fill("Your content was good.");
    await page.getByRole("button", { name: "Approve and share" }).click();
    await expect(page.getByText("Approved by Sample Teacher.")).toBeVisible();
    await expect(page.getByText("Wording helped by AI.")).toHaveCount(0);
  });

  test("a hidden word is not sent, and comes back in the draft", async ({
    page,
  }) => {
    const { teacher, path } = await noted();
    await signInAs(page, teacher);
    await page.goto(path);
    await page.getByRole("button", { name: ASK }).click();
    await page.getByRole("button", { name: "grammar", exact: true }).click();
    const sent = page.waitForRequest(
      (request) =>
        request.method() === "POST" &&
        !!request.postData()?.includes("[Hidden 1] mistakes"),
    );
    await page.getByRole("button", { name: SEND }).click();
    await sent;
    await expect(
      page.getByText("Your teacher noticed: grammar mistakes.").first(),
    ).toBeVisible();
  });

  test("for a student under 18 AI is not offered, and the page does not say why", async ({
    page,
  }) => {
    const teacher = await addPerson(["teacher"], "Sample Teacher");
    const child = await addChild("Sample Young");
    const batchId = await addBatch("Sample Morning", [teacher.id], [child]);
    const activityId = await addActivity(teacher, batchId, "Phones in class");
    const id = await addNote(teacher, activityId, "Sample Young", NOTE);
    await signInAs(page, teacher);
    await page.goto(`/activities/${activityId}/feedback/${id}`);
    await expect(
      page.getByText("AI drafts are not available for this feedback."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: ASK })).toHaveCount(0);
    expect(await page.getByRole("main").innerText()).not.toMatch(
      /\b18\b|\bage\b|birth|consent/i,
    );
    await screen(page, "feedback-ai-not-available");
    await page.getByLabel(/Did well/).fill("Your content was good.");
    await page.getByRole("button", { name: "Approve and share" }).click();
    await expect(page.getByText("Approved by Sample Teacher.")).toBeVisible();
  });

  test("a slow draft never removes what the teacher has begun to write", async ({
    page,
  }) => {
    const { teacher, path } = await noted();
    await signInAs(page, teacher);
    await page.goto(path);
    await page.getByRole("button", { name: ASK }).click();
    await expect(page.getByRole("button", { name: SEND })).toBeVisible();
    let go = () => {};
    const wait = new Promise<void>((done) => (go = done));
    await page.route(
      (url) => url.pathname === path,
      async (route) => {
        if (route.request().method() === "POST") await wait;
        await route.fallback();
      },
      { times: 1 },
    );
    await page.getByRole("button", { name: SEND }).click();
    await page.getByLabel(/Did well/).fill("My own words");
    go();
    await expect(page.getByText("An AI draft is ready.")).toBeVisible();
    await expect(page.getByLabel(/Did well/)).toHaveValue("My own words");
    await page.getByRole("button", { name: "Approve and share" }).click();
    await expect(page.getByText("Approved by Sample Teacher.")).toBeVisible();
    await expect(page.getByText("Wording helped by AI.")).toHaveCount(0);
  });

  test("when the AI cannot be reached the form still works", async ({
    page,
  }) => {
    const { teacher, path } = await noted();
    await signInAs(page, teacher);
    await page.goto(path);
    await page.getByRole("button", { name: ASK }).click();
    await expect(page.getByRole("button", { name: SEND })).toBeVisible();
    await page.route(
      (url) => url.pathname === path,
      (route) =>
        route.request().method() === "POST" ? route.abort() : route.fallback(),
      { times: 1 },
    );
    await page.getByRole("button", { name: SEND }).click();
    await expect(page.getByText(/The AI cannot be reached/)).toBeVisible();
    await screen(page, "feedback-ai-failed");
    await page.getByLabel(/Did well/).fill("Your content was good.");
    await page.getByRole("button", { name: "Approve and share" }).click();
    await expect(page.getByText("Approved by Sample Teacher.")).toBeVisible();
  });
});

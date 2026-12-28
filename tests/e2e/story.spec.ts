import type { Page } from "@playwright/test";
import { LESSON_PAGES, pdfWith } from "../pdf";
import { AI_PORT, PORT } from "./settings";
import { addBatch, addPerson, expect, screen, signInAs, test } from "./world";

/**
 * "Phase 3 is done when": from a PDF to approved material, to a five-minute quiz, to the topics to revisit; and on to
 * practice and the growth profile. Everything is done on the screens, once without AI and once with the mock.
 */
const TOPIC = "Polite requests";
const SECRET = "Softer than an order";
const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: typeof name === "string" });

for (const ai of [false, true])
  test.describe(ai ? "with the mock AI" : "without AI", () => {
    test.use({ baseURL: `http://127.0.0.1:${ai ? AI_PORT : PORT}` });

    test("from a PDF to material, a quiz, topics to revisit, practice and the growth profile", async ({
      page: teacher,
      browser,
      baseURL,
    }) => {
      test.setTimeout(120_000);
      const one = await addPerson(["teacher"], "Sample Teacher");
      const two = await addPerson(["student"], "Sample Student");
      await addBatch("Sample Story", [one.id], [two.id]);
      const context = await browser.newContext({
        baseURL,
        viewport: teacher.viewportSize(),
      });
      const student = await context.newPage();

      await test.step("the PDF becomes approved and published material", async () => {
        await signInAs(teacher, one);
        await teacher.goto("/resources/new");
        await teacher.getByLabel("Title").fill("Asking politely");
        await button(teacher, "Continue").click();
        await teacher.getByLabel(/Upload a PDF/).setInputFiles({
          name: "Lesson.pdf",
          mimeType: "application/pdf",
          buffer: Buffer.from(await pdfWith(LESSON_PAGES)),
        });
        await button(teacher, "Upload").click();
        await expect(
          teacher.getByText("2 pages, all with text."),
        ).toBeVisible();
        if (ai) {
          await button(teacher, "Draft a section with AI").click();
          await button(teacher, "Show me the text first").click();
          await button(teacher, "Send this text to the AI").click();
          await expect(
            teacher.getByText("AI draft", { exact: true }),
          ).toBeVisible();
        } else {
          await expect(button(teacher, "Draft a section with AI")).toHaveCount(
            0,
          );
          await button(teacher, "Write a section").click();
          await teacher
            .getByLabel("Item 1", { exact: true })
            .fill("Could you help me?");
          await button(teacher, "Save the section").click();
          await expect(teacher.getByText("Could you help me?")).toHaveCount(1);
        }
        await button(teacher, "Approve this version").click();
        await button(teacher, "Publish to Sample Story").click();
        await expect(
          teacher.getByText(/^Students see version 1/),
        ).toBeVisible();

        await signInAs(student, two);
        await student.goto("/learn");
        await student.getByRole("link", { name: "Asking politely" }).click();
        await expect(student.getByText(/Version 1/)).toBeVisible();
      });

      await test.step("a five-minute quiz is made, published and taken", async () => {
        await teacher.goto("/quizzes/questions");
        await teacher.getByRole("link", { name: "New question" }).click();
        await teacher.getByLabel("Topic").fill(TOPIC);
        await teacher
          .getByLabel("Question", { exact: true })
          .fill("Which one is polite?");
        await teacher.getByLabel("Choice 1", { exact: true }).fill("Give me");
        await teacher.getByLabel("Choice 2", { exact: true }).fill("Could you");
        await teacher.getByLabel("Choice 2 is right").check();
        await teacher.getByLabel(/^Explanation/).fill(SECRET);
        await button(teacher, "Save and write another").click();
        await expect(
          teacher.getByLabel("Question", { exact: true }),
        ).toHaveValue("");
        await teacher
          .getByLabel("Kind of question")
          .selectOption("short_answer");
        await teacher
          .getByLabel("Question", { exact: true })
          .fill("Ask for a pen.");
        await button(teacher, "Save").click();
        await teacher.waitForURL(/\/quizzes\/questions\?course=/);

        await teacher.goto("/quizzes/new");
        await teacher.getByLabel("Title").fill("Five minutes");
        await expect(teacher.getByLabel("Minutes to answer")).toHaveValue("5");
        for (const kind of ["choice", "written"])
          await teacher
            .getByLabel(`${TOPIC}, Easy, ${kind}: how many`)
            .fill("1");
        await button(teacher, "Make a draft").click();
        await button(teacher, "Publish to Sample Story").click();
        await expect(teacher.getByText("0 of 1 finished")).toBeVisible();

        await student.goto("/my-quizzes");
        await student.getByRole("link", { name: "Five minutes" }).click();
        await button(student, "Start").click();
        await student.getByLabel("Give me").check();
        await student.getByLabel(/Ask for a pen/).fill("Pen, please.");
        await button(student, "Hand in").click();
        await expect(student.getByText(/^You are finished/)).toBeVisible();
        expect(await student.content()).not.toContain(SECRET);
      });

      await test.step("the teacher sees which topic to explain again, and makes practice about it", async () => {
        await teacher.reload();
        await teacher.getByRole("link", { name: "Sample Student" }).click();
        await teacher.getByLabel("Your mark").selectOption("partly");
        await button(teacher, "Save the mark").click();
        await expect(
          teacher.getByText(/^Partly right, marked by/),
        ).toBeVisible();
        await button(teacher, "Close").click();
        await teacher.getByRole("link", { name: "Back to the quiz" }).click();
        await button(teacher, "Close it now").click();
        await button(teacher, "Close it now").last().click();
        await expect(teacher.getByText("Sample Story. Closed")).toBeVisible();
        await expect(teacher.getByText("0 of 2 answers right")).toBeVisible();

        await teacher.getByRole("link", { name: /^Make practice/ }).click();
        await expect(teacher.getByLabel("Topic")).toHaveValue(TOPIC);
        await teacher.getByLabel("Kind of practice").selectOption("speaking");
        await teacher.getByLabel("Title").fill("Ask for something");
        await teacher
          .getByLabel("Prompt 1", { exact: true })
          .fill("You need a pen. What do you say?");
        await teacher
          .getByLabel("Example answer 1")
          .fill("Excuse me, could I borrow a pen?");
        await button(teacher, "Save").click();
        await button(teacher, "Give this practice").click();
        await expect(teacher.getByText("By Sample Teacher")).toBeVisible();
      });

      await test.step("the student practises", async () => {
        await student.reload();
        await expect(student.getByText(SECRET)).toBeVisible();
        await student.goto("/growth");
        await expect(
          student.getByText('Do the practice "Ask for something"'),
        ).toBeVisible();
        await student
          .getByRole("link", { name: "Practise", exact: true })
          .first()
          .click();
        await button(student, /^Show prompt 1/).click();
        await student
          .getByLabel(/You need a pen/)
          .fill("Excuse me, could I have a pen, please?");
        await button(student, "Hand in").click();
        await expect(student.getByText(/could I borrow a pen/)).toBeVisible();
        if (ai) {
          await button(student, "Show me what is sent").click();
          await button(student, "Send it").click();
          await expect(
            student.getByText("Written by AI, not by your teacher"),
          ).toBeVisible();
        } else
          await expect(student.getByText(/^AI is switched off/)).toBeVisible();
      });

      await test.step("both see each source by itself in the growth profile", async () => {
        await student.goto("/growth");
        await expect(student.getByText(/^Quiz result, /)).toBeVisible();
        await expect(student.getByText(/^Practice, /)).toBeVisible();
        await expect(
          student.getByText(/^AI practice feedback, not from a teacher, /),
        ).toHaveCount(ai ? 1 : 0);
        await expect(
          student.getByText(/^Not enough evidence yet/),
        ).toBeVisible();
        await screen(student, ai ? "story-growth-ai" : "story-growth");
        await teacher.goto(`/teacher/students/${two.id}/growth`);
        await expect(teacher.getByText(/^Quiz result, /)).toBeVisible();
        await expect(teacher.getByText(/^Practice, /)).toBeVisible();
      });
      await context.close();
    });
  });

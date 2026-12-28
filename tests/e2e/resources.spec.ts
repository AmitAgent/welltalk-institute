import { LESSON_PAGES, pdfWith } from "../pdf";
import { addPdf, createResource } from "@/modules/resources";
import { AI_PORT } from "./settings";
import {
  accessOf,
  addBatch,
  addMaterial,
  addPerson,
  expect,
  screen,
  signInAs,
  test,
} from "./world";

const pdfFile = async (
  pages: (string | null)[],
  name = "Polite requests.pdf",
) => ({
  name,
  mimeType: "application/pdf",
  buffer: Buffer.from(await pdfWith(pages)),
});

test("a teacher goes from a PDF to published material, and a student reads it", async ({
  page,
  browser,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  await addBatch("Sample Morning", [teacher.id], [student.id]);
  await signInAs(page, teacher);
  await page.goto("/resources");
  await expect(
    page.getByRole("heading", { level: 1, name: "No lesson material yet" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "New material" }).click();
  await page.getByLabel("Title").fill("Polite requests");
  await page.getByLabel(/Level/).fill("Beginners");
  await screen(page, "material-new");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/\/resources\/[0-9a-f]{8}-/);

  // A scan is accepted, and the page says plainly what it is.
  await page.getByLabel(/Upload a PDF/).setInputFiles(await pdfFile([null]));
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(page.getByText(/This PDF is a scan/)).toBeVisible();
  await page
    .getByLabel(/Use another PDF/)
    .setInputFiles(await pdfFile(LESSON_PAGES));
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  await expect(page.getByText("2 pages, all with text.")).toBeVisible();

  await page.getByRole("button", { name: "Write a section" }).click();
  await page.getByLabel("Item 1", { exact: true }).fill("Could you help me?");
  await page
    .getByLabel(/Meaning, example or hint for item 1/)
    .fill("क्या आप मेरी मदद कर सकते हैं?");
  await page.getByRole("button", { name: "Save the section" }).click();
  await expect(
    page.getByRole("heading", { level: 3, name: "Vocabulary" }),
  ).toBeVisible();
  await screen(page, "material-draft");
  await page.getByRole("button", { name: "Approve this version" }).click();
  await expect(
    page.getByRole("heading", { name: "Version 1, approved" }),
  ).toBeVisible();
  await expect(page.getByText("Students cannot see it")).toBeVisible();
  await page.getByLabel("Students may open Polite requests.pdf too").check();
  await page.getByRole("button", { name: "Publish to Sample Morning" }).click();
  await expect(page.getByText(/^Students see version 1/)).toBeVisible();
  await screen(page, "material-published");

  const context = await browser.newContext({ viewport: page.viewportSize() });
  const own = await context.newPage();
  await signInAs(own, student);
  await own.goto("/learn");
  await own.getByRole("link", { name: "Polite requests" }).click();
  await expect(own.getByText("Could you help me?")).toBeVisible();
  await expect(own.getByText("By Sample Teacher. Version 1")).toBeVisible();
  await screen(own, "student-material");
  for (const name of [
    "Open this material as a PDF",
    "Open Polite requests.pdf",
  ]) {
    const href = await own.getByRole("link", { name }).getAttribute("href");
    const file = await own.request.get(href!);
    expect(file.headers()).toMatchObject({
      "content-type": "application/pdf",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    });
    expect((await file.body()).subarray(0, 5).toString()).toBe("%PDF-");
    if (!href!.startsWith("/files")) continue;
    // The address it ends at is signed for this student. It is nothing to a visitor or to another person.
    expect(file.url()).toMatch(/until=\d+&key=/);
    const bare = await own.request.get(file.url().split("?")[0]!);
    expect(bare.status()).toBe(404);
    const visitor = await browser.newContext();
    const refused = await visitor.request.get(file.url());
    expect(refused.headers()["content-type"]).not.toContain("pdf");
    await visitor.close();
    const asTeacher = await page.request.get(file.url());
    expect(asTeacher.status()).toBe(404);
  }

  await page
    .getByRole("button", { name: "Take it away from students" })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Take it away from students" })
    .click();
  await expect(page.getByText("Students cannot see it")).toBeVisible();
  await own.reload();
  await expect(own.getByText("Could you help me?")).toHaveCount(0);
  await context.close();
});

test("the upload address checks who sends, from where, and how much", async ({
  page,
  baseURL,
  request,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const batch = await addBatch("Sample Evening", [teacher.id], []);
  const id = await addMaterial(teacher, batch, "Greetings", [
    { text: "Good evening", more: "" },
  ]);
  const url = `/api/resources/${id}/pdf`;
  const { buffer: data } = await pdfFile(LESSON_PAGES);
  const headers = { origin: baseURL!, "content-type": "application/pdf" };
  expect((await request.post(url, { data, headers })).status()).toBe(401);
  await signInAs(page, teacher);
  const send = (over: object) =>
    page.request.post(url, { data, headers, ...over });
  expect(
    (
      await send({ headers: { ...headers, origin: "https://example.com" } })
    ).status(),
  ).toBe(403);
  const large = await send({ data: Buffer.alloc(10 * 1024 * 1024 + 1) });
  expect(large.status()).toBe(413);
  const fake = await send({ data: Buffer.from("<script>alert(1)</script>") });
  expect(fake.status()).toBe(400);
  expect(await fake.json()).toEqual({
    error: "This is not a PDF. Choose a PDF file.",
  });
  expect((await send({})).status()).toBe(200);
});

test("material stays readable when the teacher starts a new version", async ({
  page,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const batch = await addBatch("Sample Noon", [teacher.id], []);
  const id = await addMaterial(teacher, batch, "Greetings", [
    { text: "Good evening", more: "Said after sunset" },
  ]);
  await signInAs(page, teacher);
  await page.goto(`/resources/${id}`);
  await page.getByRole("button", { name: "Start a new version" }).click();
  await expect(
    page.getByRole("heading", { name: "Version 2, not approved" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Edit Words" }).click();
  await page.getByLabel("Item 1", { exact: true }).fill("Good night");
  await page.getByRole("button", { name: "Save the section" }).click();
  await expect(page.getByText("Good night")).toBeVisible();
  // Only in the published version. Counting also waits for the page that comes back.
  await expect(page.getByText("Good evening")).toHaveCount(1);
  await expect(page.getByText(/^Students see version 1/)).toBeVisible();
  await screen(page, "material-new-version");
});

test.describe("with the mock AI", () => {
  test.use({ baseURL: `http://127.0.0.1:${AI_PORT}` });

  test("AI drafts a section from the chosen pages, and again without touching the others", async ({
    page,
  }) => {
    const teacher = await addPerson(["teacher"], "Sample Teacher");
    const batch = await addBatch("Sample Night", [teacher.id], []);
    const access = accessOf(teacher, "teacher");
    const id = await createResource(access, batch, {
      title: "Borrow and lend",
      level: "",
      description: "",
    });
    await addPdf(access, id, {
      name: "Lesson.pdf",
      bytes: await pdfWith(LESSON_PAGES),
    });
    await signInAs(page, teacher);
    await page.goto(`/resources/${id}`);
    await page.getByRole("button", { name: "Write a section" }).click();
    await page.getByLabel("Heading").fill("My rules");
    await page.getByLabel("Item 1", { exact: true }).fill("Say please");
    await page.getByRole("button", { name: "Save the section" }).click();
    // At once, before the saved section arrives: what is open must stay open.

    await page.getByRole("button", { name: "Draft a section with AI" }).click();
    await page.getByLabel("First page").fill("2");
    await screen(page, "material-ai-choose");
    await page.getByRole("button", { name: "Show me the text first" }).click();
    const text = page.getByRole("region", { name: "Text to send" });
    await expect(text).toContainText("Borrow means");
    await expect(text).not.toContainText("Polite requests");
    await screen(page, "material-ai-text");
    await page
      .getByRole("button", { name: "Send this text to the AI" })
      .click();
    await expect(page.getByText("AI draft", { exact: true })).toBeVisible();
    await expect(page.getByText(/^Page 2:/).first()).toBeVisible();
    await expect(
      page.getByText("Tell a story about a trip to the moon."),
    ).toBeVisible();
    await expect(page.getByText("It is not in the lesson.")).toBeVisible();
    await screen(page, "material-ai-draft");

    await page.getByRole("button", { name: /^Draft again with AI/ }).click();
    await page.getByRole("button", { name: "Show me the text first" }).click();
    await page
      .getByRole("button", { name: "Send this text to the AI" })
      .click();
    await expect(page.getByText(/^Page 1:/).first()).toBeVisible();
    await expect(page.getByText("Say please")).toBeVisible();
    await page.getByRole("button", { name: "Approve this version" }).click();
    await expect(
      page.getByRole("heading", { name: "Version 1, approved" }),
    ).toBeVisible();
  });
});

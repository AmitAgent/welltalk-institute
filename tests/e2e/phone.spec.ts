import type { Page } from "@playwright/test";
import { getDatabase } from "@/db";
import { activities } from "@/db/schema";
import { eq } from "drizzle-orm";
import { setActivityStatus } from "@/modules/activities";
import { approveAndShare } from "@/modules/evaluations/feedback";
import { listOwnFeedback } from "@/modules/evaluations/student";
import { readNotes } from "@/modules/evaluations/notes";
import {
  accessOf,
  addActivity,
  addBatch,
  addMaterial,
  addNote,
  addPerson,
  checkScreen,
  expect,
  signInAs,
  tenantId,
  test,
} from "./world";

// A step that hangs is a fault here, not something to wait a minute for.
test.use({ actionTimeout: 10_000 });

/** An ordinary phone on a slow mobile line: a processor 4 times slower, 1 Mbit/s down, 0.3 s for each answer. */
async function slow(page: Page) {
  const phone = await page.context().newCDPSession(page);
  await phone.send("Network.enable");
  await phone.send("Network.emulateNetworkConditions", {
    offline: false,
    latency: 300,
    downloadThroughput: 1_000_000 / 8,
    uploadThroughput: 500_000 / 8,
  });
  await phone.send("Emulation.setCPUThrottlingRate", { rate: 4 });
}

const LONG = "Venkatanarasimharajuvaripeta Subramaniam Sample";
const HINDI = "अनुष्का नमूना";
const HINDI_NOTE = "आवाज़ साफ़ थी, लेकिन वाक्य बहुत छोटे थे।";

async function classOf(first = "Sample One") {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], first);
  const other = await addPerson(["student"], "Sample Two");
  const batch = await addBatch(
    "Sample Morning",
    [teacher.id],
    [student.id, other.id],
  );
  const activity = await addActivity(teacher, batch, "Phones in class");
  const access = accessOf(teacher, "teacher");
  await setActivityStatus(access, activity, "in_progress");
  return { teacher, student, other, batch, activity, access };
}

for (const width of [360, 390])
  test(`on a slow phone, ${width} px: a teacher writes and shares, a student reads`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(90_000);
    const { teacher, student, activity, access } = await classOf();
    await page.setViewportSize({ width, height: 780 });
    await slow(page);
    await signInAs(page, teacher);
    await page.getByRole("link", { name: "Write notes" }).click();
    // The tap is answered at once, long before the page is there.
    await expect(page.locator("[data-waiting]").first()).toBeAttached({
      timeout: 250,
    });
    await expect(
      page.getByRole("heading", { level: 1, name: "Sample One" }),
    ).toBeVisible();
    await page.getByLabel(/What did you notice/).fill("Clear voice");
    await page
      .getByRole("button", { name: /Save and (go|write)/ })
      .first()
      .dblclick();
    const note = async () =>
      (await readNotes(access, activity)).targets.find(
        (target) => target.name === student.name,
      )!.saved;
    await expect.poll(note).toMatchObject({ note: "Clear voice", version: 1 });

    await page.goto(`/activities/${activity}`);
    await checkScreen(page);
    await page.getByRole("link", { name: "Sample One" }).click();
    await page.getByLabel(/Did well/).fill("Everyone could hear you.");
    const share = page.getByRole("button", { name: "Approve and share" });
    await share.dblclick();
    await expect(page.getByRole("button", { name: "Sharing" })).toBeVisible({
      timeout: 250,
    });
    await expect(page.getByText("Approved by Sample Teacher.")).toBeVisible();
    await expect(page.getByText("Version 2")).toHaveCount(0);
    await checkScreen(page);

    const context = await browser.newContext({
      viewport: { width, height: 780 },
    });
    const own = await context.newPage();
    await slow(own);
    await signInAs(own, student);
    await checkScreen(own);
    await own.getByRole("link", { name: /Read your feedback/ }).click();
    await expect(own.getByText("Everyone could hear you.")).toBeVisible();
    await checkScreen(own);
    await context.close();
  });

test("without a connection a form keeps what was typed, and then saves once", async ({
  page,
}) => {
  const { teacher, batch } = await classOf();
  await signInAs(page, teacher);
  await page.goto("/activities/new");
  await page.getByLabel("Title").fill("A story from home");
  await page.getByLabel("Kind of activity").fill("Storytelling");
  await page.getByLabel(/^Instructions/).fill("Two minutes each.");
  const add = page.getByRole("button", { name: "Add activity" });
  await page.context().setOffline(true);
  await add.click();
  await expect(page.getByText(/^We got no answer/)).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("A story from home");
  await expect(page.getByLabel(/^Instructions/)).toHaveValue(
    "Two minutes each.",
  );
  await page.context().setOffline(false);
  await slow(page);
  await add.dblclick();
  await page.waitForURL(/\/activities\/[0-9a-f]{8}-/);
  const made = await getDatabase().withTenant(tenantId, ({ tx }) =>
    tx.select().from(activities).where(eq(activities.batchId, batch)),
  );
  expect(made.filter((one) => one.title === "A story from home")).toHaveLength(
    1,
  );
});

/** Tab until this control has the focus, as someone without a mouse does. */
async function tabTo(page: Page, name: RegExp) {
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press("Tab");
    const text = await page.evaluate(() => {
      const at = document.activeElement as HTMLInputElement | null;
      return at?.labels?.[0]?.textContent ?? at?.textContent ?? "";
    });
    if (name.test(text)) return;
  }
  throw new Error(`The keyboard never reaches ${name}.`);
}

test("notes and feedback work by keyboard alone", async ({ page }) => {
  const { teacher, other } = await classOf();
  await signInAs(page, teacher);
  await tabTo(page, /^Write notes$/);
  await page.keyboard.press("Enter");
  await expect(page.getByLabel(/What did you notice/)).toBeVisible();
  await tabTo(page, /What did you notice/);
  await page.keyboard.type("Good eye contact");
  await tabTo(page, /^Save and go to/);
  await page.keyboard.press("Enter");
  await expect(page.getByLabel(/What did you notice/)).toHaveValue("");
  await tabTo(page, /What did you notice/);
  await page.keyboard.type("Spoke slowly");
  await tabTo(page, /^Save and write feedback/);
  await page.keyboard.press("Enter");
  await page.waitForURL("**/feedback/*");
  await tabTo(page, /Did well/);
  await page.keyboard.type("We understood every word.");
  await tabTo(page, /^Approve and share$/);
  await page.keyboard.press("Enter");
  await expect(page.getByText("Approved by Sample Teacher.")).toBeVisible();
  expect(await listOwnFeedback(accessOf(other, "student"))).toMatchObject([
    { didWell: "We understood every word." },
  ]);
});

for (const [kind, name, words] of [
  [
    "a very long name",
    LONG,
    "Supercalifragilisticexpialidociousness ".repeat(3),
  ],
  ["Hindi", HINDI, HINDI_NOTE],
] as const)
  test(`the screens hold ${kind} and text twice as large, on 360 px`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(60_000);
    const { teacher, student, batch, activity, access } = await classOf(name);
    await approveAndShare(
      access,
      await addNote(teacher, activity, name, words, 7),
      {
        didWell: words,
        workOn: words,
        nextStep: words,
        reason: "",
        basedOn: null,
        seen: 0,
      },
    );
    await addMaterial(teacher, batch, words.trim().slice(0, 100), [
      { text: words, more: words },
    ]);
    const context = await browser.newContext();
    const own = await context.newPage();
    for (const [device, person, paths] of [
      [
        page,
        teacher,
        [
          "/teacher",
          "/activities",
          `/activities/${activity}`,
          `/activities/${activity}/notes`,
          `/teacher/batches/${batch}`,
          `/teacher/students/${student.id}/growth`,
          "/resources",
        ],
      ],
      [own, student, ["/student", "/growth", "/learn", "/my-quizzes"]],
    ] as const) {
      await device.setViewportSize({ width: 360, height: 780 });
      await signInAs(device, person);
      for (const path of paths) {
        expect((await device.goto(path))!.status(), path).toBe(200);
        await checkScreen(device);
        // What a phone's own setting for large text does.
        await device.evaluate(() => {
          document.documentElement.style.fontSize = "200%";
        });
        await checkScreen(device);
      }
    }
    await context.close();
  });

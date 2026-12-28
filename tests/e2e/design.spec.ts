import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

// The component page and sample shells exist only on the development server.
test.use({ baseURL: "http://127.0.0.1:3106" });

const SHELLS = ["director", "teacher", "student"].map(
  (role) => `/dev/shells/${role}`,
);
const isPhone = (page: Page) => page.viewportSize()!.width < 768;
const focusedText = (page: Page) =>
  page.evaluate(() => document.activeElement?.textContent?.trim());

for (const path of [
  "/sign-in",
  "/no-such-page",
  "/dev/components",
  ...SHELLS,
]) {
  test(`${path} has no sideways scroll, accessibility or browser errors`, async ({
    page,
  }) => {
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error" && !message.text().includes("404"))
        problems.push(message.text());
    });
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await page.evaluate(() => document.fonts.ready);

    const widths = await page.evaluate(() => ({
      content: document.documentElement.scrollWidth,
      screen: document.documentElement.clientWidth,
    }));
    expect(widths.content).toBeLessThanOrEqual(widths.screen);

    // Includes text contrast, names, roles and heading order. Frames are checked as pages of their own.
    const { violations } = await new AxeBuilder({ page })
      .exclude("iframe")
      .analyze();
    expect(
      violations.map((v) => [v.id, v.nodes.map((n) => n.html).slice(0, 3)]),
    ).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test("everything that can be pressed is at least 44 px high", async ({
  page,
}) => {
  for (const path of ["/dev/components", ...SHELLS]) {
    await page.goto(path);
    const small = await page
      .locator("button:visible, a:visible, input:visible, select:visible")
      .evaluateAll((elements) =>
        elements
          .filter((e) => e.getBoundingClientRect().height < 44)
          .map((e) => e.outerHTML.slice(0, 120)),
      );
    expect(small, path).toEqual([]);
  }
});

test("fonts come from the app and no other server is contacted", async ({
  page,
}) => {
  const hosts = new Set<string>();
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http")) hosts.add(url.host);
  });
  await page.goto("/dev/components");
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts]
      .filter((font) => font.status === "loaded")
      .map((font) => font.family.replaceAll('"', ""));
  });
  expect(new Set(loaded)).toEqual(
    new Set([
      "Inter Variable",
      "Noto Sans Devanagari Variable",
      "Anek Latin Variable",
      "Anek Devanagari Variable",
    ]),
  );
  expect([...hosts]).toEqual(["127.0.0.1:3106"]);
});

test("the menu shows on the right side for the screen and marks the page", async ({
  page,
}) => {
  await page.goto("/dev/shells/director");
  const menu = page.getByRole("navigation", { name: "Main" });
  await expect(menu).toHaveCount(1);
  const box = (await menu.boundingBox())!;
  if (isPhone(page)) {
    expect(box.y + box.height).toBeCloseTo(page.viewportSize()!.height, 0);
    await expect(menu.getByRole("listitem")).toHaveCount(4);
  } else {
    expect(box.x).toBeLessThan(40);
    await expect(menu.getByRole("listitem")).toHaveCount(6);
  }
  await expect(menu.locator("[aria-current=page]")).toHaveText("Overview");
  await menu.getByRole("link", { name: "Students" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Students" }),
  ).toBeVisible();
  await expect(menu.locator("[aria-current=page]")).toHaveText("Students");
});

test("on phones the main task comes before starting something new", async ({
  page,
}) => {
  await page.goto("/dev/shells/teacher");
  const top = async (name: string) =>
    (await page
      .getByRole("link", { name })
      .filter({ visible: true })
      .boundingBox())!.y;
  const taskFirst = (await top("Continue notes")) < (await top("New activity"));
  expect(taskFirst).toBe(isPhone(page));
  await expect(page.locator("header a:visible")).toHaveCount(
    isPhone(page) ? 0 : 1,
  );
});

test("the shell works by keyboard, from the skip link to the last page", async ({
  page,
}) => {
  await page.goto("/dev/shells/director");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to the page" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await page.keyboard.press("Tab");
  expect(await focusedText(page)).toBe("Add student");

  if (isPhone(page)) {
    const more = page.getByRole("button", { name: "More" });
    await more.focus();
    await page.keyboard.press("Enter");
    const sheet = page.getByRole("dialog", { name: "More pages" });
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    await expect(more).toBeFocused();
    await page.keyboard.press("Enter");
    await sheet.getByRole("link", { name: "Settings" }).focus();
    await page.keyboard.press("Enter");
    await expect(sheet).toBeHidden();
  } else {
    await page.getByRole("link", { name: "Settings" }).focus();
    await page.keyboard.press("Enter");
  }
  await expect(
    page.getByRole("heading", { level: 1, name: "Settings" }),
  ).toBeVisible();
});

test("every focused control shows a dark ring", async ({ page }) => {
  // Without transitions, so a colour is never read halfway.
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of ["/dev/shells/teacher", "/dev/components"]) {
    await page.goto(path);
    // Every shell and page has at least eight stops at every size.
    for (let step = 0; step < 8; step++) {
      await page.keyboard.press("Tab");
      const ring = await page.evaluate(() => {
        const style = getComputedStyle(document.activeElement!);
        return {
          matchesInk:
            style.outlineColor === getComputedStyle(document.body).color,
          line: `${style.outlineStyle} ${style.outlineWidth}`,
          on: document.activeElement!.outerHTML.slice(0, 80),
        };
      });
      expect(ring).toMatchObject({ matchesInk: true, line: "solid 2px" });
    }
  }
});

test("dialog: keeps focus inside, closes on Escape, returns focus", async ({
  page,
}) => {
  await page.goto("/dev/components");
  const opener = page.getByRole("button", { name: "Open dialog" });
  await opener.focus();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Move Student 1" });
  await expect(dialog).toBeVisible();
  for (let step = 0; step < 6; step++) {
    await page.keyboard.press("Tab");
    // The browser may stop on its own address bar, which reports as the body. The page behind is never reached.
    expect(
      await page.evaluate(() => {
        const active = document.activeElement!;
        return active === document.body || !!active.closest("dialog");
      }),
    ).toBe(true);
  }
  const { violations } = await new AxeBuilder({ page })
    .include("dialog[open]")
    .analyze();
  expect(violations.map((v) => v.id)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
});

test("tabs: one stop, then arrow keys, Home and End", async ({ page }) => {
  await page.goto("/dev/components");
  const tab = (name: string) => page.getByRole("tab", { name });
  await tab("Students").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab("Teachers")).toBeFocused();
  await expect(page.getByRole("tabpanel")).toHaveText("1 teacher.");
  await page.keyboard.press("End");
  await expect(tab("History")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(tab("Students")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("tabpanel")).toBeFocused();
});

test("saving keeps focus on the button and ignores a second press", async ({
  page,
}) => {
  await page.goto("/dev/components");
  await page.getByRole("button", { name: "Save", exact: true }).focus();
  await page.keyboard.press("Enter");
  const saving = page.getByRole("button", { name: "Saving" });
  await expect(saving).toBeFocused();
  await expect(saving).toHaveAttribute("aria-disabled", "true");
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toBeFocused();
});

test("a field error is tied to its field", async ({ page }) => {
  await page.goto("/dev/components");
  const field = page.getByLabel("Activity title");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toHaveAccessibleDescription(/Give the activity a title/);
});

test("a toast leaves by itself; one that needs action stays", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto("/dev/components");
  const status = page.getByRole("status");
  await page.getByRole("button", { name: "Show toast", exact: true }).click();
  const saved = status.getByText("Note saved.");
  await expect(saved).toBeVisible();
  await page.clock.runFor(7_000);
  await expect(saved).toBeHidden();

  await page.getByRole("button", { name: "Show toast that stays" }).click();
  await page.clock.runFor(60_000);
  const offline = status.getByText(/You are offline/);
  await expect(offline).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();
  await expect(offline).toBeHidden();
});

test("motion stops when the device asks for less", async ({ page }) => {
  const moving = () =>
    page.evaluate(
      () =>
        [...document.querySelectorAll("*")].filter((element) => {
          const style = getComputedStyle(element);
          return (
            style.animationName !== "none" ||
            style.transitionDuration.split(", ").some((d) => parseFloat(d) > 0)
          );
        }).length,
    );
  await page.goto("/dev/components");
  await page.getByRole("button", { name: "Open dialog" }).click();
  expect(await moving()).toBeGreaterThan(0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await moving()).toBe(0);
});

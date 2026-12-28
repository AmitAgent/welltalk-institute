import type { Page, PageScreenshotOptions } from "@playwright/test";

/**
 * The repository is public, so every picture for it is taken here. Everything marked `data-secret` is covered. The
 * page is also searched for things that look like a secret and are not marked; finding one stops the picture.
 */
export async function takePicture(page: Page, options: PageScreenshotOptions) {
  const found = await page.evaluate(() => {
    const LOOKS_SECRET: [string, RegExp][] = [
      ["a link token", /(?<![\w-])[\w-]{43}(?![\w-])/],
      ["a link", /\/(invitation|reset-password)#\S/],
      ["a two-factor address", /otpauth:/],
      ["a two-factor key", /\b[A-Z2-7]{32,}|\b([A-Z2-7]{4}\s){6}/],
      ["a backup code", /(?<![\w-])[A-Za-z0-9]{5}-[A-Za-z0-9]{5}(?![\w-])/],
    ];
    const problems: string[] = [];
    // Typed passwords and codes are covered too, but an empty field stays visible.
    for (const input of document.querySelectorAll("input")) {
      const secret =
        input.name === "code" ||
        input.type === "password" ||
        /password|one-time-code/.test(input.autocomplete);
      if (secret && input.value) input.dataset.secret = "";
    }
    // Each element's own words, one by one: joined together, two harmless texts can look like a token.
    const open = [...document.body.querySelectorAll("*")].filter(
      (element) => !element.closest("[data-secret], script, style"),
    );
    const text = open
      .flatMap((element) => [
        [...element.childNodes]
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.nodeValue)
          .join(""),
        element instanceof HTMLInputElement ||
        element instanceof HTMLTextAreaElement
          ? element.value
          : "",
      ])
      .join("\n");
    for (const [name, pattern] of LOOKS_SECRET)
      if (pattern.test(text)) problems.push(name);
    // A QR code is a drawing, so it is known by its label.
    if (
      open.some((element) =>
        element.matches('[aria-label*="QR" i], [alt*="QR" i]'),
      )
    )
      problems.push("a QR code");
    return problems;
  });
  if (found.length > 0)
    throw new Error(
      `No picture taken: the page shows ${found.join(", ")} without data-secret.`,
    );
  // A tall picture taken while scrolled would show what waits above the screen, such as the skip link.
  if (options.fullPage) await page.evaluate(() => window.scrollTo(0, 0));
  return page.screenshot({
    ...options,
    mask: [page.locator("[data-secret]")],
    maskColor: "#5F5858",
  });
}

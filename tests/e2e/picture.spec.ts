import { expect, test } from "@playwright/test";
import { takePicture } from "../../scripts/lib/picture";

// One size is enough: playwright.config.ts runs this file on desktop only.

const TOKEN = "Ab3_-".repeat(8) + "xyz";
const SECRETS = {
  "a link": `<p>http://127.0.0.1/invitation#${TOKEN}</p>`,
  "a link token": `<textarea>${TOKEN}</textarea>`,
  "a two-factor key": `<strong>${"ABCD ".repeat(10)}</strong>`,
  "a backup code": "<ul><li>aB3dE-fG4hI</li></ul>",
  "a QR code": '<svg role="img" aria-label="QR code for the app"></svg>',
};

for (const [name, html] of Object.entries(SECRETS))
  test(`a picture that would show ${name} is refused, and allowed once covered`, async ({
    page,
  }) => {
    await page.setContent(html);
    await expect(takePicture(page, {})).rejects.toThrow(name);
    await page.setContent(`<div data-secret>${html}</div>`);
    expect((await takePicture(page, {})).length).toBeGreaterThan(0);
  });

test("a covered secret and a typed password leave no trace in the picture", async ({
  page,
}) => {
  const picture = async (secret: string) => {
    await page.setContent(`
      <p data-secret style="width: 200px; height: 20px; overflow: hidden">${secret}</p>
      <input autocomplete="new-password" value="${secret}">`);
    return takePicture(page, {});
  };
  // Two different secrets give the same picture, byte for byte.
  expect((await picture("first")).equals(await picture("other one"))).toBe(
    true,
  );
});

test("ordinary names, emails and addresses are not mistaken for secrets", async ({
  page,
}) => {
  await page.setContent(`
    <p>Sample Student 433bd910-d1cc-49ad-b42d-a25c8c0cf91a</p>
    <p>433bd910-d1cc-49ad-b42d-a25c8c0cf91a@example.com</p>
    <input value="someone@example.com"><input type="password">`);
  expect((await takePicture(page, {})).length).toBeGreaterThan(0);
});

import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
import { takePicture } from "./lib/picture";

/** The component page and sample shells. `npm run screenshots:app` takes the real screens. Needs `npm run dev`. Pass another address if it is not on port 3000. */
const base = process.argv[2] ?? "http://localhost:3000";
const folder = "docs/screenshots/phase-1-part-b";
const SIZES = {
  phone: { width: 390, height: 844 },
  desktop: { width: 1280, height: 900 },
};

mkdirSync(folder, { recursive: true });
const browser = await chromium.launch();
try {
  for (const [size, viewport] of Object.entries(SIZES)) {
    const page = await browser.newPage({ viewport });
    for (const role of ["director", "teacher", "student"]) {
      await page.goto(`${base}/dev/shells/${role}`);
      await page.evaluate(() => document.fonts.ready);
      await takePicture(page, { path: `${folder}/${role}-${size}.png` });
    }
    await page.goto(`${base}/dev/components`);
    await page.evaluate(() => document.fonts.ready);
    // The shell frames at the end load only when seen, and have their own pictures.
    await page.addStyleTag({
      content: "section:has(iframe) { display: none }",
    });
    await takePicture(page, {
      path: `${folder}/components-${size}.png`,
      fullPage: true,
    });
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(`Saved in ${folder}`);

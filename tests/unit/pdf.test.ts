import { deflateSync } from "node:zlib";
import { expect, it } from "vitest";
import { InputError } from "@/lib/input-error";
import {
  looksLikePdf,
  PDF_MAX_BYTES,
  PDF_MAX_PAGES,
  readPdf,
} from "@/modules/files/pdf-text";
import { hindiPdf, LESSON_PAGES, pdfWith } from "../pdf";

const refusal = async (bytes: Uint8Array, timeoutMs?: number) => {
  const error = await readPdf(bytes, timeoutMs).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(InputError);
  return (error as InputError).message;
};

it("reads the text of each page", async () => {
  expect(await readPdf(await pdfWith(LESSON_PAGES))).toEqual(
    LESSON_PAGES.map((page) => expect.stringContaining(page.slice(0, 30))),
  );
});

it("a scan has pages and no text, and one picture between text pages is found", async () => {
  expect(await readPdf(await pdfWith([null, null]))).toEqual(["", ""]);
  // A page number alone is not a text.
  expect(await readPdf(await pdfWith([LESSON_PAGES[0]!, "Page 2"]))).toEqual([
    expect.stringContaining("Polite requests"),
    "",
  ]);
});

it("looks at the file and not at its name", async () => {
  expect(looksLikePdf(Buffer.from("PK\u0003\u0004 a zip"))).toBe(false);
  expect(await refusal(Buffer.from("<html>hello</html>"))).toMatch(/not a PDF/);
  expect(await refusal(Buffer.from("%PDF-1.7 and then nothing"))).toMatch(
    /cannot be read/,
  );
});

it("refuses what is too large, too long, locked or too slow", async () => {
  expect(await refusal(new Uint8Array(PDF_MAX_BYTES + 1))).toMatch(/10 MB/);
  const long = Array.from({ length: PDF_MAX_PAGES + 1 }, () => "A page");
  expect(await refusal(await pdfWith(long))).toMatch(/more than 60 pages/);
  expect(
    await refusal(await pdfWith(["Secret"], { userPassword: "sample" })),
  ).toMatch(/locked with a password/);
  expect(await refusal(await pdfWith(LESSON_PAGES), 1)).toMatch(/too long/);
  // One slow file does not block the next.
  expect(await readPdf(await pdfWith(LESSON_PAGES))).toHaveLength(2);
});

it("stops a small file that unpacks into far more than it should", async () => {
  // Half a megabyte that becomes 400 MB of spaces.
  const packed = deflateSync(Buffer.alloc(400 * 1024 * 1024, 32), { level: 1 });
  const bytes = new Uint8Array(
    Buffer.concat([
      Buffer.from(
        "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 9 9] /Contents 4 0 R >>\nendobj\n" +
          `4 0 obj\n<< /Length ${packed.length} /Filter /FlateDecode >>\nstream\n`,
      ),
      packed,
      Buffer.from(
        "\nendstream\nendobj\ntrailer << /Root 1 0 R /Size 5 >>\n%%EOF",
      ),
    ]),
  );
  expect(await refusal(bytes)).toMatch(/too much memory/);
  expect(await readPdf(await pdfWith(LESSON_PAGES))).toHaveLength(2);
}, 20_000);

it("many at once wait for their turn, and too many are refused at once", async () => {
  const bytes = await pdfWith(LESSON_PAGES);
  const answers = await Promise.all(
    Array.from({ length: 14 }, () =>
      readPdf(bytes).then(
        (pages) => pages.length,
        (error: Error) => error.message,
      ),
    ),
  );
  expect(answers.filter((answer) => answer === 2)).toHaveLength(12);
  expect(answers.filter((answer) => answer !== 2)).toEqual([
    expect.stringMatching(/Many files/),
    expect.stringMatching(/Many files/),
  ]);
});

it("the exported PDF is a real one, with Hindi that can be read again", async () => {
  const bytes = await hindiPdf();
  expect(looksLikePdf(bytes)).toBe(true);
  const [page] = await readPdf(bytes);
  expect(page).toContain("शब्दावली");
  expect(page).toContain("Polite");
});

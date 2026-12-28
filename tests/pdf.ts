import PDFDocument from "pdfkit";
import { materialPdf } from "@/modules/resources/export";

/** A real PDF with one page for each text. Null is a page with only a drawing, like a scan. */
export function pdfWith(
  pages: (string | null)[],
  options: { userPassword?: string } = {},
): Promise<Uint8Array<ArrayBuffer>> {
  const pdf = new PDFDocument({ autoFirstPage: false, ...options });
  const chunks: Buffer[] = [];
  return new Promise((resolve) => {
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    for (const text of pages) {
      pdf.addPage();
      if (text === null) pdf.rect(80, 80, 300, 200).fill("#888888");
      else pdf.text(text);
    }
    pdf.end();
  });
}

export const LESSON_PAGES = [
  "Polite requests. Could you help me, please? We use could to ask politely.",
  "Borrow means to take something and give it back later. May I borrow your pen?",
];
export const hindiPdf = () =>
  materialPdf({
    title: "शब्दावली",
    about: ["Sample"],
    sections: [{ title: "Words", items: [{ text: "Polite", more: "विनम्र" }] }],
  });

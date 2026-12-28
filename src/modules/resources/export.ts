import { join } from "node:path";
import PDFDocument from "pdfkit";

/** Both alphabets in one font. Licence in src/assets/fonts/LICENSE.txt. */
const font = (name: string) =>
  join(process.cwd(), "src/assets/fonts", `NotoSansDevanagari_${name}.ttf`);
/** Hindi and English must be shaped one after the other, or Hindi letters do not join. */
const RUNS =
  /[\u0900-\u097f\u200c\u200d][\u0900-\u097f\u200c\u200d ]*|[^\u0900-\u097f]+/g;

const MARGIN = 56;

export type Printable = {
  title: string;
  /** Lines under the title, such as the batch, author, version and date. */
  about: string[];
  sections: { title: string; items: { text: string; more: string }[] }[];
};

/** A4, black on white, for printing or sending. */
export function materialPdf({
  title,
  about,
  sections,
}: Printable): Promise<Uint8Array<ArrayBuffer>> {
  const pdf = new PDFDocument({
    size: "A4",
    margins: { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN },
    font: font("400Regular"),
    bufferPages: true,
    info: { Title: title, Producer: "WellTalk", Creator: "WellTalk" },
    lang: "en",
  });
  const chunks: Buffer[] = [];
  const done = new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    pdf.on("error", reject);
  });
  pdf.registerFont("text", font("400Regular"));
  pdf.registerFont("strong", font("700Bold"));

  const write = (
    text: string,
    { size = 11, strong = false, indent = 0, muted = false } = {},
  ) => {
    pdf
      .font(strong ? "strong" : "text")
      .fontSize(size)
      .fillColor("black", muted ? 0.7 : 1);
    for (const line of text.normalize("NFC").split("\n")) {
      const runs = line.match(RUNS) ?? [" "];
      runs.forEach((run, i) =>
        pdf.text(run, i === 0 ? MARGIN + indent : undefined, undefined, {
          continued: i < runs.length - 1,
          lineGap: 3,
          width: pdf.page.width - 2 * MARGIN - indent,
        }),
      );
    }
  };
  /** A heading never stands alone at the foot of a page. */
  const room = (height: number) => {
    if (pdf.y + height > pdf.page.height - MARGIN) pdf.addPage();
  };

  write(title, { size: 20, strong: true });
  pdf.moveDown(0.3);
  for (const line of about) write(line, { size: 10, muted: true });
  for (const section of sections) {
    pdf.moveDown(1);
    room(70);
    write(section.title, { size: 14, strong: true });
    pdf.moveDown(0.4);
    section.items.forEach(({ text, more }, i) => {
      room(34);
      write(`${i + 1}. ${text}`);
      if (more) write(more, { indent: 18, muted: true });
      pdf.moveDown(0.5);
    });
  }
  const { count } = pdf.bufferedPageRange();
  for (let i = 0; i < count; i++) {
    pdf.switchToPage(i);
    // Below the margin, where text would otherwise start a new page.
    pdf.page.margins.bottom = 0;
    pdf
      .font("text")
      .fontSize(9)
      .fillColor("black", 0.7)
      .text(
        `WellTalk, page ${i + 1} of ${count}`,
        MARGIN,
        pdf.page.height - 36,
        {
          align: "right",
          width: pdf.page.width - 2 * MARGIN,
          lineBreak: false,
        },
      );
  }
  pdf.end();
  return done;
}

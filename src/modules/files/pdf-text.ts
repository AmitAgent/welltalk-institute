import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Worker } from "node:worker_threads";
import { InputError } from "@/lib/input-error";

export const PDF_MAX_BYTES = 10 * 1024 * 1024;
export const PDF_MAX_PAGES = 60;
const PAGE_MAX_CHARACTERS = 20_000;
const TIMEOUT_MS = 15_000;
/**
 * A small file can unpack into gigabytes, and the thread's own limit does not count that kind of memory. So the whole
 * server's memory is watched while a file is read. An ordinary file needs far less than this.
 */
const MAX_MORE_BYTES = 350 * 1024 * 1024;
const WATCH_MS = 20;
/** Reading takes a lot of memory, so only two at the same moment. A few more wait for their turn. */
const AT_ONCE = 2;
const WAITING = 10;
let running = 0;
const queue: (() => void)[] = [];
async function takeTurn() {
  if (running < AT_ONCE) running++;
  else await new Promise<void>((begin) => queue.push(begin));
}
/** The place goes straight to the next one, so nobody can slip in between. */
function endTurn() {
  const next = queue.shift();
  if (next) next();
  else running--;
}

const refuse = (message: string): never => {
  throw new InputError("file", message);
};

/** The name and the type a browser sends can be anything. The first bytes cannot. */
export const looksLikePdf = (bytes: Uint8Array) =>
  Buffer.from(bytes.subarray(0, 1024)).includes("%PDF-");

/**
 * In its own thread, with its own memory limit, so a file made to hang or to fill the memory is simply stopped. It
 * draws nothing, runs nothing from the file and loads nothing from outside.
 */
const READER = `
const { parentPort, workerData } = require("node:worker_threads");
console.log = console.warn = () => {};
(async () => {
  const pdf = await import(workerData.library);
  const file = await pdf.getDocument({
    data: workerData.bytes, verbosity: 0, isEvalSupported: false, enableXfa: false,
    disableFontFace: true, useSystemFonts: false, disableAutoFetch: true, disableStream: true,
  }).promise;
  if (file.numPages > workerData.maxPages) return { problem: "pages", pages: file.numPages };
  const pages = [];
  for (let n = 1; n <= file.numPages; n++) {
    const page = await file.getPage(n);
    const { items } = await page.getTextContent();
    let text = "";
    for (const item of items) {
      if (text.length > workerData.maxCharacters) break;
      if (typeof item.str === "string") text += item.str + (item.hasEOL ? "\\n" : "");
    }
    pages.push(text.slice(0, workerData.maxCharacters));
    page.cleanup();
  }
  return { pages };
})().then(
  (answer) => parentPort.postMessage(answer),
  (error) => parentPort.postMessage({ problem: error && error.name === "PasswordException" ? "password" : "broken" }),
);`;

type Answer =
  | { pages: string[] }
  | { problem: "pages"; pages: number }
  | { problem: "password" | "broken" | "too_long" | "memory" };

function readInThread(bytes: Uint8Array, timeoutMs: number) {
  const library = createRequire(join(process.cwd(), "package.json")).resolve(
    "pdfjs-dist/legacy/build/pdf.mjs",
  );
  return new Promise<Answer>((done) => {
    const thread = new Worker(READER, {
      eval: true,
      // Nothing of the app's settings reaches it.
      env: {},
      stdout: true,
      stderr: true,
      workerData: {
        bytes: new Uint8Array(bytes),
        library: pathToFileURL(library).href,
        maxPages: PDF_MAX_PAGES,
        maxCharacters: PAGE_MAX_CHARACTERS,
      },
      resourceLimits: { maxOldGenerationSizeMb: 256 },
    });
    const finish = (answer: Answer) => {
      clearTimeout(timer);
      clearInterval(watch);
      void thread.terminate();
      done(answer);
    };
    const timer = setTimeout(() => finish({ problem: "too_long" }), timeoutMs);
    const before = process.memoryUsage.rss();
    const watch = setInterval(() => {
      if (process.memoryUsage.rss() - before > MAX_MORE_BYTES)
        finish({ problem: "memory" });
    }, WATCH_MS);
    thread.once("message", finish);
    thread.once("error", () => finish({ problem: "broken" }));
    thread.once("exit", () => finish({ problem: "broken" }));
  });
}

const tidy = (page: string) =>
  page
    .normalize("NFC")
    // PostgreSQL cannot store the zero character, and the others mean nothing.
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\ufffe\uffff]/g, "")
    .replace(
      /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g,
      "",
    )
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

/** Fewer letters than this on a page is a page number or nothing: the rest is a picture. */
const FEW_LETTERS = 15;
export const hasText = (page: string) =>
  (page.match(/\p{L}/gu) ?? []).length >= FEW_LETTERS;

/** The text of each page. A page that is only a picture is an empty text. */
export async function readPdf(
  bytes: Uint8Array,
  timeoutMs = TIMEOUT_MS,
): Promise<string[]> {
  if (bytes.length > PDF_MAX_BYTES)
    refuse("This file is larger than 10 MB. Choose a smaller one.");
  if (!looksLikePdf(bytes)) refuse("This is not a PDF. Choose a PDF file.");
  if (queue.length >= WAITING)
    refuse("Many files are being read. Try again in a minute.");
  await takeTurn();
  let answer: Answer;
  try {
    answer = await readInThread(bytes, timeoutMs);
  } finally {
    endTurn();
  }
  if ("problem" in answer)
    return refuse(
      {
        pages: `This PDF has more than ${PDF_MAX_PAGES} pages. Upload only the part for this lesson.`,
        password:
          "This PDF is locked with a password. Save it without one and try again.",
        broken: "This PDF cannot be read. It may be damaged. Try another one.",
        memory:
          "This PDF needs too much memory to read. Upload a smaller part of it.",
        too_long:
          "Reading this PDF took too long. Upload a smaller part of it.",
      }[answer.problem],
    );
  return answer.pages.map(tidy).map((page) => (hasText(page) ? page : ""));
}

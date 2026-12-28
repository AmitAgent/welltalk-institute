import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const TOKENS_FILE = "src/styles/tokens.css";
const tokens = Object.fromEntries(
  [
    ...readFileSync(TOKENS_FILE, "utf8").matchAll(
      /--color-([a-z-]+): (#[0-9a-f]{6});/g,
    ),
  ].map((match) => [match[1]!, match[2]!]),
);

const NAMED =
  "black|white|red|green|blue|yellow|orange|purple|pink|gr[ae]y|brown|navy|teal|gold|silver|crimson|maroon|cyan|magenta|lime|indigo|violet|slate|zinc|neutral|stone|amber|emerald|sky|fuchsia|rose";
const RAW_COLOURS = [
  /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi,
  /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/gi,
  // Tailwind's own palette, such as text-white or bg-red-500
  new RegExp(
    `\\b(?:bg|text|border(?:-[trblxy])?|outline|ring|fill|stroke|decoration|from|via|to|accent|caret|divide|shadow|placeholder)-(?:black|white|(?:${NAMED})-\\d{2,3})\\b`,
    "g",
  ),
  // color: red, background="white", fill={'black'}
  new RegExp(
    `\\b(?:color|background|backgroundColor|border\\w*|outline\\w*|fill|stroke)["']?\\s*[:=]\\s*[{"'\`]*(?:[\\w.%]+ )*(?:${NAMED})\\b(?!-)`,
    "gi",
  ),
];
const rawColours = (text: string) =>
  RAW_COLOURS.flatMap((pattern) => text.match(pattern) ?? []);

describe("raw colours", () => {
  const files = globSync("src/**/*.{ts,tsx,css}").filter(
    (file) => file !== TOKENS_FILE,
  );

  it("appear in no page, component or style outside the token file", () => {
    expect(files).toContain("src/app/page.tsx");
    const found = files
      .map((file) => [file, rawColours(readFileSync(file, "utf8"))] as const)
      .filter(([, colours]) => colours.length > 0);
    expect(found).toEqual([]);
  });

  it.each([
    'className="bg-[#e00b0b]"',
    'style={{ color: "#fff" }}',
    'style={{ color: "red" }}',
    "border: 1px solid white;",
    '<path fill="black" />',
    "background: rgb(0 0 0 / 50%);",
    'className="text-white"',
    'className="hover:bg-red-500/50"',
  ])("are caught in %s", (code) => {
    expect(rawColours(code)).not.toEqual([]);
  });

  it.each([
    'className="bg-indigo text-surface border-line"',
    "color: var(--color-ink);",
    '<path fill="none" stroke="currentColor" />',
    '<a href="#main">',
  ])("are not reported for %s", (code) => {
    expect(rawColours(code)).toEqual([]);
  });
});

it("the tokens are exactly those in DESIGN.md", () => {
  const text = readFileSync("docs/DESIGN.md", "utf8");
  const documented: Record<string, string> = Object.fromEntries(
    [...text.matchAll(/^\| ([a-z-]+) \| (#[0-9A-F]{6}) \|/gm)].map((m) => [
      m[1]!,
      m[2]!.toLowerCase(),
    ]),
  );
  documented["brand-link-hover"] = /hover (#[0-9A-F]{6})/
    .exec(text)![1]!
    .toLowerCase();
  expect(tokens).toEqual(documented);
});

describe("contrast", () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => {
      const c = parseInt(hex.slice(at, at + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const contrast = (a: string, b: string) => {
    const [light, dark] = [luminance(tokens[a]!), luminance(tokens[b]!)].sort(
      (x, y) => y - x,
    );
    return (light! + 0.05) / (dark! + 0.05);
  };

  it.each([
    ["surface", "brand"],
    ["surface", "brand-link"],
    ["brand", "surface"],
    ["brand-link", "brand-soft"],
    ["brand-link", "paper"],
    ["brand-link-hover", "paper"],
    ["ink", "paper"],
    ["ink", "brand-soft"],
    ["ink-muted", "paper"],
    ["ink-muted", "line"],
    ["indigo", "surface"],
    ["surface", "ink"],
    ["error", "paper"],
  ])("%s text on %s is at least 4.5:1", (text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ["control-line", "surface", "field border"],
    ["control-line", "paper", "field border"],
    ["error", "surface", "field border with an error"],
    ["ink", "brand", "focus ring on the phone header"],
    ["ink", "paper", "focus ring"],
    ["surface", "ink", "focus ring in a toast"],
    ["indigo", "indigo-soft", "progress bar"],
    ["ink-muted", "paper", "AI outline"],
  ])("%s on %s is at least 3:1 (%s)", (a, b) => {
    expect(contrast(a, b)).toBeGreaterThanOrEqual(3);
  });
});

import { plainLines } from "@/lib/lines";

/**
 * Reads pasted cells or a CSV file. Spreadsheets paste with tabs and save with commas or semicolons, so the first line
 * decides. A quoted cell may hold the separator, a line break or a doubled quote.
 */
export function readTable(text: string): { line: number; cells: string[] }[] {
  const source = plainLines(text.replace(/^\uFEFF/, ""));
  const first = source.slice(0, source.indexOf("\n") + 1 || undefined);
  const separator = ["\t", ";", ","].find((mark) => first.includes(mark));
  const rows: { line: number; cells: string[] }[] = [];
  let line = 1;
  let row = { line, cells: [""] };
  let quoted = false;
  const add = (char: string) => {
    row.cells[row.cells.length - 1] += char;
  };
  for (let i = 0; i < source.length; i++) {
    const char = source[i]!;
    if (char === "\n") line++;
    if (quoted) {
      if (char !== '"') add(char);
      else if (source[i + 1] === '"') add(source[++i]!);
      else quoted = false;
    } else if (char === '"' && row.cells.at(-1)!.trim() === "") {
      row.cells[row.cells.length - 1] = "";
      quoted = true;
    } else if (char === separator) row.cells.push("");
    else if (char === "\n") {
      rows.push(row);
      row = { line, cells: [""] };
    } else add(char);
  }
  rows.push(row);
  return rows
    .map(({ line, cells }) => ({ line, cells: cells.map((c) => c.trim()) }))
    .filter(({ cells }) => cells.some((cell) => cell !== ""));
}

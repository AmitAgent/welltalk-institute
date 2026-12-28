import { expect, it } from "vitest";
import { readDate } from "@/modules/people/import";
import { readTable } from "@/modules/people/table";

const cells = (text: string) => readTable(text).map((row) => row.cells);

it.each([
  ["commas", "Name,Email\nA,a@x"],
  ["semicolons", "Name;Email\nA;a@x"],
  ["tabs, as pasted from a spreadsheet", "Name\tEmail\nA\ta@x"],
  ["Windows line ends and a byte order mark", "\uFEFFName,Email\r\nA,a@x\r\n"],
  ["blank lines and spaces", "Name , Email\n\n , \n A,a@x \n\n"],
])("reads %s", (_, text) => {
  expect(cells(text)).toEqual([
    ["Name", "Email"],
    ["A", "a@x"],
  ]);
});

it("keeps separators, line breaks and quotes inside a quoted cell, and counts lines as a file does", () => {
  const rows = readTable(
    'Name,Note\n"Last, First","two\nlines"\nB,"say ""hi"""',
  );
  expect(rows).toEqual([
    { line: 1, cells: ["Name", "Note"] },
    { line: 2, cells: ["Last, First", "two\nlines"] },
    { line: 4, cells: ["B", 'say "hi"'] },
  ]);
});

it("does not let a quote in the middle of a name swallow the rest", () => {
  expect(cells('Name,X\nAnna "Ann" B,1\nC,2')).toHaveLength(3);
});

it.each([
  ["25/03/2010", "2010-03-25"],
  ["5-3-2010", "2010-03-05"],
  ["2010-03-25", "2010-03-25"],
  // Left as they are, so the check that follows refuses them.
  ["03/25/2010", "2010-25-03"],
  ["25/03/10", "25/03/10"],
  ["", ""],
])("the date %s is read as %s", (text, day) => {
  expect(readDate(text)).toBe(day);
});

import { expect, it } from "vitest";
import { addDays, dayIn, dayText, isUnder18 } from "@/lib/dates";
import { whenIs } from "@/modules/batches/places";

it("the day is the institute's day, not the server's", () => {
  const lateEvening = new Date("2026-12-28T20:00:00Z");
  expect(dayIn("Asia/Kolkata", lateEvening)).toBe("2026-12-29");
  expect(dayIn("UTC", lateEvening)).toBe("2026-12-28");
});

it.each([
  ["2008-12-28", "2026-12-27", true],
  ["2008-12-28", "2026-12-28", false],
  ["2008-12-29", "2026-12-28", true],
  ["2008-02-29", "2026-02-28", true],
  ["2008-02-29", "2026-03-01", false],
  ["2008-01-31", "2026-01-31", false],
])("born %s, on %s: under 18 is %s", (born, today, under) => {
  expect(isUnder18(born, today)).toBe(under);
});

it("days are added and written without a time zone moving them", () => {
  expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
  expect(dayText("2026-12-01")).toBe("1 December 2026");
});

it.each([
  ["2026-01-01", null, "now"],
  ["2026-06-15", null, "now"],
  ["2026-06-16", null, "later"],
  ["2026-01-01", "2026-06-16", "now"],
  ["2026-01-01", "2026-06-15", "before"],
  // Cancelled before it began
  ["2026-07-01", "2026-07-01", "before"],
])(
  "a place from %s, no longer from %s, is %s on 15 June",
  (startsOn, endsBefore, when) => {
    expect(whenIs({ startsOn, endsBefore }, "2026-06-15")).toBe(when);
  },
);

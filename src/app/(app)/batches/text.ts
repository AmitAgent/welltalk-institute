import { dayText } from "@/lib/dates";

/** "3 students", "1 student" */
export const count = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** "From 1 June 2026 to 30 June 2026", or as much of it as is known. */
export function datesText(first: string | null, last: string | null) {
  if (first && last && last < first)
    return `${dayText(first)}, ended the same day`;
  if (first && last) return `${dayText(first)} to ${dayText(last)}`;
  if (first) return `From ${dayText(first)}`;
  if (last) return `Until ${dayText(last)}`;
  return "No dates set";
}

export const teachersText = (names: string[]) =>
  names.length > 0 ? names.join(", ") : "No teacher";

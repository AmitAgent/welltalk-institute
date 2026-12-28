/** Calendar days are written "2026-12-28" everywhere: they compare as text and no time zone can shift them. */
export type Day = string;

/** Which day it is at the institute, not on the server. */
export const dayIn = (timeZone: string, now = new Date()): Day =>
  new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);

export const addDays = (day: Day, days: number): Day =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

const ADULT_AGE = 18;

/** Someone born on 29 February turns 18 on 1 March when that year has no 29 February. */
export const isUnder18 = (birthDate: Day, today: Day) =>
  today < `${Number(birthDate.slice(0, 4)) + ADULT_AGE}${birthDate.slice(4)}`;

/** "28 December 2026" */
export const dayText = (day: Day) =>
  new Intl.DateTimeFormat("en-GB", {
    dateStyle: "long",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));

/** What a clock on the wall there shows, as "2026-12-29T10:30", the form a date and time field uses. */
export const localTime = (moment: Date, timeZone: string) =>
  new Intl.DateTimeFormat("sv-SE", {
    timeZone,
    dateStyle: "short",
    timeStyle: "short",
  })
    .format(moment)
    .replace(" ", "T");

/** The moment when a clock there shows this. Null when it is not a real date and time. */
export function momentAt(local: string, timeZone: string): Date | null {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(local)) return null;
  const asUtc = Date.parse(`${local}:00Z`);
  if (Number.isNaN(asUtc)) return null;
  // The difference between that clock and UTC, taken twice because it can change close to the moment itself.
  let moment = asUtc;
  for (let i = 0; i < 2; i++)
    moment =
      asUtc -
      (Date.parse(`${localTime(new Date(moment), timeZone)}:00Z`) - moment);
  const found = new Date(moment);
  return localTime(found, timeZone) === local ? found : null;
}

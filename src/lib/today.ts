import { dayIn } from "./dates";
import { getEnv } from "./env";

/** Today at the institute. Kept apart from ./dates.ts, which the browser also uses. */
export const today = () => dayIn(getEnv().TIME_ZONE);

/** "28 December 2026 at 14:05", in the institute's time. */
export const momentText = (moment: Date) =>
  new Intl.DateTimeFormat("en-GB", {
    dateStyle: "long",
    timeStyle: "short",
    timeZone: getEnv().TIME_ZONE,
  }).format(moment);

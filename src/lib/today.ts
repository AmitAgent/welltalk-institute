import { dayIn } from "./dates";
import { getEnv } from "./env";

/** Today at the institute. Kept apart from ./dates.ts, which the browser also uses. */
export const today = () => dayIn(getEnv().TIME_ZONE);

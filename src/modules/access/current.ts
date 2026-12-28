import { cookies } from "next/headers";
import { cache } from "react";
import { resolveAccess } from "./resolve";

/**
 * The access of the current request, looked up once per request. It reads `cookies()` and not `headers()`: after an
 * action replaces the session, only `cookies()` already holds the new one when the page is drawn again.
 */
export const getAccess = cache(async () => {
  const sent = (await cookies()).getAll();
  const cookie = sent
    .map(({ name, value }) => `${name}=${encodeURIComponent(value)}`)
    .join("; ");
  return resolveAccess(new Headers({ cookie }));
});

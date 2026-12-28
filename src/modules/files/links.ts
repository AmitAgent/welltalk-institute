import { createHmac, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/lib/env";
import type { Access } from "@/modules/access";

export const LINK_MINUTES = 5;

const sign = (sourceId: string, membershipId: string, until: number) =>
  createHmac("sha256", getEnv().AUTH_SECRET)
    .update(`file-link\n${sourceId}\n${membershipId}\n${until}`)
    .digest("base64url");

/** An address for one file, one person and a few minutes. The person must be signed in too when they open it. */
export function fileLink(access: Access, sourceId: string, now = Date.now()) {
  const until = now + LINK_MINUTES * 60_000;
  const query = new URLSearchParams({
    until: String(until),
    key: sign(sourceId, access.membershipId, until),
  });
  return `/files/${sourceId}?${query}`;
}

export function isFileLink(
  access: Access,
  sourceId: string,
  query: URLSearchParams,
  now = Date.now(),
) {
  const until = Number(query.get("until"));
  if (!Number.isSafeInteger(until) || until <= now) return false;
  const given = Buffer.from(query.get("key") ?? "");
  const right = Buffer.from(sign(sourceId, access.membershipId, until));
  return given.length === right.length && timingSafeEqual(given, right);
}

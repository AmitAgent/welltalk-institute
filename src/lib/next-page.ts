const PLACE =
  /^\/feedback\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type Next = `/feedback/${string}`;

/** Where to go after signing in. Only links that WellTalk gives out, so an address can never lead to another website. */
export const nextPage = (value: unknown): Next | null =>
  typeof value === "string" && PLACE.test(value) ? (value as Next) : null;

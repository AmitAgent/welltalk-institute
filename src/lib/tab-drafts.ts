/**
 * What a student has written and not handed in stays in the browser tab, so a reload loses nothing. The key names the
 * person: on a shared phone the next one may use the same tab.
 */
const PREFIX = "welltalk-draft:";
/** Written by earlier versions, without a person. */
const OLD = ["welltalk-practice:", "welltalk-quiz:"];

export const draftKey = (
  owner: string,
  kind: "practice" | "quiz",
  id: string,
) => `${PREFIX}${owner}:${kind}:${id}`;

/** Removes everyone's, or everyone's but this person's. */
export function clearDrafts(
  store: Pick<Storage, "key" | "length" | "removeItem">,
  keep?: string,
) {
  const keys = Array.from({ length: store.length }, (_, i) => store.key(i));
  for (const key of keys)
    if (
      key &&
      (OLD.some((start) => key.startsWith(start)) ||
        (key.startsWith(PREFIX) &&
          !(keep && key.startsWith(`${PREFIX}${keep}:`))))
    )
      store.removeItem(key);
}

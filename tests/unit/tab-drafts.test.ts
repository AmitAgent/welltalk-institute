import { expect, it } from "vitest";
import { clearDrafts, draftKey } from "@/lib/tab-drafts";

it("one person's unfinished answers in a tab are removed for the next person, and nothing else is", () => {
  const data = new Map<string, string>();
  const store = {
    get length() {
      return data.size;
    },
    key: (index: number) => [...data.keys()][index] ?? null,
    removeItem: (key: string) => void data.delete(key),
  };
  const mine = draftKey("me", "practice", "task:1");
  for (const key of [
    mine,
    draftKey("them", "practice", "task:1"),
    draftKey("them", "quiz", "attempt"),
    // Kept without a name by an earlier version of the app.
    "welltalk-practice:task:1",
    "welltalk-quiz:attempt",
    "something else",
  ])
    data.set(key, "words");
  clearDrafts(store, "me");
  expect([...data.keys()]).toEqual([mine, "something else"]);
  clearDrafts(store);
  expect([...data.keys()]).toEqual(["something else"]);
});

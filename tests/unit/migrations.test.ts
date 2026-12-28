import { expect, it } from "vitest";
import { readJournal, readRollback } from "../../scripts/lib/migrations";

it.each(readJournal().map((entry) => entry.tag))(
  "%s has a rollback file",
  (tag) => {
    expect(readRollback(tag).trim()).not.toBe("");
  },
);

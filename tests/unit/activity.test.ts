import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { ACTION_TEXT, asSentence, fieldsText } from "@/app/(app)/activity/text";

it("every action the code writes has words on the activity screen", () => {
  const code = globSync("src/modules/**/*.ts")
    .map((file) => readFileSync(file, "utf8"))
    .join("\n");
  const written = new Set(
    [
      ...code.matchAll(
        /"((?:institute|person|invitation|password|password_reset|access|two_factor|oral_question)\.[a-z_]+)"/g,
      ),
    ].map((match) => match[1]!),
  );
  expect(written.size).toBeGreaterThan(10);
  // These are put together from two words, so they are listed here.
  for (const action of ["created", "changed", "archived", "restored"])
    for (const what of ["course", "batch"]) written.add(`${what}.${action}`);
  for (const action of ["created", "changed", "ended"])
    for (const what of ["teacher_assignment", "enrollment"])
      written.add(`${what}.${action}`);
  for (const action of [
    "created",
    "changed",
    "status_changed",
    "people_changed",
    "archived",
    "restored",
    "deleted",
  ])
    written.add(`activity.${action}`);
  for (const action of [
    "created",
    "changed",
    "source_added",
    "drafted",
    "ai_drafted",
    "approved",
    "discarded",
    "published",
    "unpublished",
    "archived",
    "restored",
  ])
    written.add(`resource.${action}`);
  for (const action of ["created", "changed", "archived", "restored"])
    written.add(`question.${action}`);
  for (const action of [
    "created",
    "published",
    "changed",
    "closed",
    "archived",
    "attempt_allowed",
    "marked",
  ])
    written.add(`quiz.${action}`);
  for (const action of [
    "created",
    "changed",
    "opened",
    "closed",
    "archived",
    "restored",
    "assigned",
    "unassigned",
  ])
    written.add(`practice.${action}`);
  for (const action of ["changed", "removed", "restored"])
    written.add(`growth_step.${action}`);
  for (const action of ["published", "corrected", "taken_down"])
    written.add(`announcement.${action}`);
  for (const action of [
    "enrollment.moved",
    "consent.given",
    "consent.withdrawn",
    "note.saved",
    "note.corrected",
    "feedback.drafted",
    "feedback.ai_drafted",
    "feedback.shared",
    "feedback.corrected",
    "feedback.rejected",
  ])
    written.add(action);
  expect(Object.keys(ACTION_TEXT).sort()).toEqual([...written].sort());
});

it("names changed fields in plain words, and only for a change", () => {
  expect(
    fieldsText("person.changed", ["guardian_phone", "date_of_birth"]),
  ).toBe("parent's phone, date of birth");
  expect(fieldsText("person.created", ["name"])).toBeNull();
});

it("puts no full stop after a question", () => {
  expect(asSentence("Tea or coffee?")).toBe("Tea or coffee?");
  expect(asSentence("My day")).toBe("My day.");
});

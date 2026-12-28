import type { Overview } from "@/modules/overview";
import { LATE_DAYS } from "@/modules/overview";
import { count } from "../batches/text";

/**
 * What can need the Director. The number on the overview and the list behind it come from the same part of the
 * overview, through `size` and the page `needs/[need]`.
 */
export const NEEDS = {
  "late-feedback": {
    size: ({ late }: Overview) =>
      late.reduce((sum, activity) => sum + activity.notes, 0),
    title: (n: number) =>
      `${count(n, "note")} waiting for feedback more than ${LATE_DAYS} days`,
    why: "The teacher has saved a note, and the student has not received feedback yet.",
  },
  "missing-details": {
    size: ({ missingDetails }: Overview) => missingDetails.length,
    title: (n: number) =>
      `${count(n, "student")} with a birth date or a parent's consent missing`,
    why: "They cannot sign in until it is recorded.",
  },
  "no-teacher": {
    size: ({ withoutTeacher }: Overview) => withoutTeacher.length,
    title: (n: number) => `${count(n, "batch", "batches")} without a teacher`,
    why: "Nobody can plan activities or give feedback there.",
  },
  "no-batch": {
    size: ({ withoutBatch }: Overview) => withoutBatch.length,
    title: (n: number) => `${count(n, "student")} without a batch`,
    why: "They see no work until they are in an open batch.",
  },
  "no-login": {
    size: ({ withoutLogin }: Overview) => withoutLogin.length,
    title: (n: number) => `${count(n, "person", "people")} without a login`,
    why: "They were not invited, or have not accepted the invitation yet.",
  },
} as const;
export type Need = keyof typeof NEEDS;
export const isNeed = (text: string): text is Need =>
  Object.hasOwn(NEEDS, text);

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

/** The numbers of one batch, worked out from the lists that its page shows. */
export const batchNumbers = ({
  activities,
  quizzes,
  practice,
}: Pick<
  Overview["batches"][number],
  "activities" | "quizzes" | "practice"
>) => ({
  held: activities.length,
  shared: sum(activities.map((one) => one.shared)),
  expected: sum(activities.map((one) => one.expected)),
  quizzes: quizzes.length,
  quizzesDone: sum(quizzes.map((one) => one.doneBy)),
  practice: practice.length,
  practiceDone: sum(practice.map((one) => one.doneBy)),
});

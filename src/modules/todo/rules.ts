import type { Day } from "@/lib/dates";

/** One thing that waits for a student. It is worked out from the records each time, so finished work leaves by itself. */
export type Todo =
  | {
      kind: "quiz";
      id: string;
      title: string;
      closesAt: Date;
      minutes: number;
      /** Their time is already running. */
      writing: boolean;
    }
  | {
      kind: "practice";
      id: string;
      title: string;
      by: string;
      dueOn: Day | null;
    }
  | {
      kind: "feedback";
      id: string;
      title: string;
      by: string;
      sharedAt: Date;
    };

/**
 * A running quiz, then what closes first, then what has no last day. Practice whose day has passed does not close any
 * more, so it waits among those.
 */
export function inOrder(
  todos: Todo[],
  today: Day,
  dayOf: (at: Date) => Day,
): Todo[] {
  const rank = (one: Todo): [number, string, number] => {
    if (one.kind === "quiz")
      return [
        one.writing ? 0 : 1,
        dayOf(one.closesAt),
        // On the same day the clock decides, and a whole day ends last.
        one.closesAt.getTime(),
      ];
    if (one.kind === "practice")
      return one.dueOn && one.dueOn >= today
        ? [1, one.dueOn, Infinity]
        : [3, one.dueOn ?? "9", 0];
    return [2, "", -one.sharedAt.getTime()];
  };
  return [...todos].sort((a, b) => {
    const [x, y] = [rank(a), rank(b)];
    return (
      x[0] - y[0] ||
      x[1].localeCompare(y[1]) ||
      (x[2] === y[2] ? 0 : x[2] < y[2] ? -1 : 1)
    );
  });
}

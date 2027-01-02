import type { ActivityStatus, TargetState } from "@/modules/activities";
import { dayText } from "@/lib/dates";

export const STATUS_TEXT: Record<ActivityStatus, string> = {
  draft: "Draft",
  ready: "Ready",
  in_progress: "In progress",
  completed: "Completed",
};

/** "Debate, 28 December 2026" */
export const kindAndDay = (activity: { type: string; heldOn: string }) =>
  `${activity.type}, ${dayText(activity.heldOn)}`;

/** What a target still needs. Used for the words in lists and for the counts, so the two cannot disagree. */
export function stepOf({ state }: Pick<TargetState, "state">) {
  if (!state) return "no_note";
  if (state.noteVersion === 0) return "writing";
  if (state.hasDraft) return "draft";
  return state.shared ? "shared" : "noted";
}
export const STEP_TEXT = {
  no_note: "No note yet",
  writing: "Being written",
  noted: "Note saved",
  draft: "Feedback draft",
  shared: "Shared",
} as const;

/** Only those from whom feedback is expected: every student, or every group. */
export function progressOf(targets: TargetState[]) {
  const expected = targets.filter((target) => target.expected);
  return {
    total: expected.length,
    noted: expected.filter((t) => (t.state?.noteVersion ?? 0) > 0).length,
    shared: expected.filter((t) => t.state?.shared).length,
  };
}

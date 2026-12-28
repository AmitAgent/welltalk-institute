import type { ActivityStatus } from "@/modules/activities";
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

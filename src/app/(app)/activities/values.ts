import type { Activity } from "@/modules/activities";

/** An activity as the form writes it. */
export const valuesOfActivity = (activity: Activity) => ({
  batchId: activity.batchId,
  title: activity.title,
  type: activity.type,
  heldOn: activity.heldOn,
  instructions: activity.instructions ?? "",
  mode: activity.mode,
  criteria: activity.criteria.join("\n"),
  maxMark: activity.maxMark?.toString() ?? "",
  showMarks: activity.showMarks ? "yes" : "no",
});

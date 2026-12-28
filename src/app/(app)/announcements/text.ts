import type { Audience } from "@/modules/announcements";
import { count } from "../batches/text";

/** "Everyone at the institute" or the name of the batch. */
export const forText = (batchName: string | null) => batchName ?? "Everyone";

/** "12 students and 1 teacher" */
export function audienceText({ students, teachers, others }: Audience) {
  const parts = [
    students > 0 && count(students, "student"),
    teachers > 0 && count(teachers, "teacher"),
    others > 0 && count(others, "Director"),
  ].filter((part) => part !== false);
  if (parts.length === 0) return "Nobody yet";
  if (parts.length === 1) return parts[0]!;
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

export const STATE_TEXT = {
  shown: "Shown now",
  ended: "Its last day has passed",
  taken_down: "Taken down",
};

export const INSIDE_ONLY =
  "It appears only inside WellTalk. Nothing is sent by email, SMS or WhatsApp.";

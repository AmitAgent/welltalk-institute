"use client";

import { ActionButton, ConfirmButton } from "@/components/ui/confirm-button";
import type { PlaceKind } from "@/modules/batches";
import { archiveAction, endPlaceAction } from "./actions";

export function ArchiveButton({
  what,
  id,
  name,
  archived,
}: {
  what: "course" | "batch";
  id: string;
  name: string;
  archived: boolean;
}) {
  if (archived)
    return (
      <ActionButton
        text={`Restore this ${what}`}
        busy="Restoring"
        action={() => archiveAction(what, id, false)}
      />
    );
  return (
    <ConfirmButton
      text={`Archive this ${what}`}
      busy="Archiving"
      title={`Archive ${name}?`}
      keep="Keep it"
      action={() => archiveAction(what, id, true)}
    >
      {what === "batch"
        ? "Its teachers and students no longer see it. Nothing is deleted, and you can restore it."
        : "You cannot add batches to it any more. Nothing is deleted, and you can restore it."}
    </ConfirmButton>
  );
}

export const EndPlaceButton = ({
  kind,
  id,
  name,
}: {
  kind: PlaceKind;
  id: string;
  name: string;
}) => (
  <ConfirmButton
    text="End it now"
    busy="Ending"
    title={`End ${name}'s time in this batch?`}
    keep="Keep it"
    action={() => endPlaceAction(kind, id)}
  >
    {kind === "teacher"
      ? "They stop seeing this batch and its students at once."
      : "They stop seeing this batch at once."}{" "}
    The dates stay in the history.
  </ConfirmButton>
);

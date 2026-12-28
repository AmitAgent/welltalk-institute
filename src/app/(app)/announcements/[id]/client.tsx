"use client";

import { useEffect } from "react";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { announcementOpenedAction, takeDownAction } from "../actions";

/** Runs when the page is really on the screen, not when a browser only loads it ahead. */
export function MarkOpened({ versionId }: { versionId: string }) {
  useEffect(() => {
    announcementOpenedAction(versionId).catch(() => {});
  }, [versionId]);
  return null;
}

export const TakeDown = ({ id }: { id: string }) => (
  <ConfirmButton
    text="Take down"
    busy="Taking down"
    title="Take this announcement down?"
    keep="Keep it"
    action={() => takeDownAction(id)}
  >
    <p>
      Nobody will see it any more. It cannot come back, but you can write a new
      one.
    </p>
  </ConfirmButton>
);

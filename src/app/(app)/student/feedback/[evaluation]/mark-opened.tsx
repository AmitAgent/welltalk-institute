"use client";

import { useEffect } from "react";
import { markOpenedAction } from "../../actions";

/** Runs when the page is really on the screen, not when a browser only loads it ahead. */
export function MarkOpened({ shareIds }: { shareIds: string[] }) {
  const ids = shareIds.join();
  useEffect(() => {
    // Without a connection it stays in the list "To do", which is no harm.
    if (ids) markOpenedAction(ids.split(",")).catch(() => {});
  }, [ids]);
  return null;
}

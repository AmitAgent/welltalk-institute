"use client";

import { useLinkStatus } from "next/link";

/** A thin line at the top from the tap until the next page is there. Placed inside a link. */
export function LinkWaiting() {
  const { pending } = useLinkStatus();
  return (
    pending && (
      <span
        aria-hidden
        data-waiting
        className="pointer-events-none fixed inset-x-0 top-0 z-50 h-4 animate-wait bg-indigo"
      />
    )
  );
}

"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "./button";

/**
 * The browser's own modal dialog: it keeps focus inside, closes on Escape and returns focus to the opener.
 * A press outside does not close it, so nothing typed is lost by accident.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
  actions,
  closeLabel = "Close",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** The main action. The close button is always added after it. */
  actions?: ReactNode;
  closeLabel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog?.open) dialog?.showModal();
    if (!open && dialog?.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[32rem] overflow-y-auto rounded-panel border border-line bg-surface p-24 text-ink backdrop:bg-ink/50 open:animate-appear"
    >
      <h2 id={titleId} className="text-22">
        {title}
      </h2>
      <div className="mt-12">{children}</div>
      <div className="mt-24 flex flex-wrap gap-12">
        {actions}
        <Button variant="quiet" onClick={() => ref.current?.close()}>
          {closeLabel}
        </Button>
      </div>
    </dialog>
  );
}

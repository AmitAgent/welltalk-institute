"use client";

import { useId, useRef, useState } from "react";
import { Button } from "./button";

/** Text to share by hand, mostly a link. Many are secret, so pictures hide them (`data-secret`) unless it is `open`. If the browser refuses to copy, the text is selected so the person can. */
export function CopyText({
  label,
  text,
  button = "Copy",
  variant,
  open,
}: {
  label: string;
  text: string;
  button?: string;
  variant?: "primary" | "secondary";
  /** Nothing secret: ordinary words, broken between words. */
  open?: boolean;
}) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copied.");
    } catch {
      field.current?.select();
      setMessage(
        "Could not copy by itself. The text is selected: copy it now.",
      );
    }
  }
  return (
    <div className="flex w-full flex-col items-start gap-8">
      <label htmlFor={id} className="font-semibold">
        {label}
      </label>
      <textarea
        ref={field}
        data-secret={open ? undefined : true}
        id={id}
        readOnly
        rows={open ? 6 : 3}
        value={text}
        className={`w-full rounded-control drawn-line border-control-line bg-paper px-12 py-12 text-16 ${open ? "" : "break-all"}`}
      />
      <div className="flex flex-wrap items-center gap-12">
        <Button variant={variant} onClick={copy}>
          {button}
        </Button>
        <p role="status">{message}</p>
      </div>
    </div>
  );
}

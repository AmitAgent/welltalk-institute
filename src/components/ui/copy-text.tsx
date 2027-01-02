"use client";

import { useId, useRef, useState } from "react";
import { Button } from "./button";

/** A link to share by hand. Many are secret, so pictures hide all of them (`data-secret`). If the browser refuses to copy, the text is selected so the person can. */
export function CopyText({
  label,
  text,
  button = "Copy",
  variant,
}: {
  label: string;
  text: string;
  button?: string;
  variant?: "primary" | "secondary";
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
        data-secret
        id={id}
        readOnly
        rows={3}
        value={text}
        className="w-full rounded-control drawn-line border-control-line bg-paper px-12 py-12 text-16 break-all"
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

"use client";

import { useState, type ComponentProps } from "react";
import { Button } from "./button";
import { TextField } from "./field";

/** Can be shown, because a long password is hard to type blind on a phone. */
export function PasswordField(
  props: Omit<ComponentProps<typeof TextField>, "type">,
) {
  const [shown, setShown] = useState(false);
  return (
    <div className="flex flex-col items-start gap-4 [&>div]:w-full">
      <TextField {...props} type={shown ? "text" : "password"} />
      <Button
        variant="quiet"
        aria-pressed={shown}
        onClick={() => setShown(!shown)}
      >
        Show password
      </Button>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextField } from "@/components/ui/field";
import { ErrorState, Loading } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";

export function PendingDemo() {
  const [saving, setSaving] = useState(false);
  return (
    <Button
      pending={saving && "Saving"}
      onClick={() => {
        setSaving(true);
        setTimeout(() => setSaving(false), 2_000);
      }}
    >
      Save
    </Button>
  );
}

export function DialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open dialog
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Move Student 1"
        closeLabel="Cancel"
        actions={<Button onClick={() => setOpen(false)}>Move</Button>}
      >
        <TextField label="Reason" optional />
      </Dialog>
    </>
  );
}

export function ToastDemo() {
  const show = useToast();
  return (
    <>
      <Button variant="secondary" onClick={() => show("Note saved.")}>
        Show toast
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          show("You are offline. The note is kept on this phone.", {
            stays: true,
          })
        }
      >
        Show toast that stays
      </Button>
    </>
  );
}

const Retry = () => {};

export const SlowDemo = () => <Loading slowAfterMs={0} onRetry={Retry} />;

export const ErrorDemo = () => (
  <ErrorState title="The draft did not arrive" onRetry={Retry}>
    Your note is saved. Try again, or write the feedback yourself.
  </ErrorState>
);

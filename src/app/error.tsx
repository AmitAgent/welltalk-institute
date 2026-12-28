"use client";

import { PlainPage } from "@/components/shell/plain-page";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <PlainPage title="Something went wrong">
      <p>Your last action may not have been saved. Please try again.</p>
      <Button onClick={reset}>Try again</Button>
    </PlainPage>
  );
}

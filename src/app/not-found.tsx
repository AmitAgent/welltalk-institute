import { PlainPage } from "@/components/shell/plain-page";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <PlainPage title="Page not found">
      <p>The address may be wrong, or you may not have access.</p>
      <ButtonLink href="/">Go to the start page</ButtonLink>
    </PlainPage>
  );
}

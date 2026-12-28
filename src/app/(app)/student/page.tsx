import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Home" };

export default async function StudentHome() {
  const { name } = await requireAccess("home.student");
  return (
    <>
      <PageHeader title="You have no feedback yet" before={name} />
      <PageBody>
        <EmptyState title="Your sign-in works">
          Activities and feedback from your teacher are not built yet. They will
          appear here.
        </EmptyState>
      </PageBody>
    </>
  );
}

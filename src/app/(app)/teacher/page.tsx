import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { EmptyState } from "@/components/ui/states";

export const metadata: Metadata = { title: "Today" };

export default async function TeacherHome() {
  const { name } = await requireAccess("home.teacher");
  return (
    <>
      <PageHeader title="You have no batches yet" before={name} />
      <PageBody>
        <EmptyState title="Your sign-in works">
          Batches, activities and notes are not built yet. They will appear
          here.
        </EmptyState>
      </PageBody>
    </>
  );
}

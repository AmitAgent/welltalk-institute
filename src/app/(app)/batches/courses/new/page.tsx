import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { CourseForm } from "../../forms";

export const metadata: Metadata = { title: "Add course" };

export default async function NewCoursePage() {
  await requireAccess("batches.manage");
  return (
    <>
      <PageHeader title="Add course" />
      <PageBody>
        <CourseForm />
      </PageBody>
    </>
  );
}

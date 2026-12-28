import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { listCoursesAndBatches } from "@/modules/batches";
import { BatchForm } from "../forms";

export const metadata: Metadata = { title: "Add batch" };

export default async function NewBatchPage() {
  const access = await requireAccess("batches.manage");
  const courses = (await listCoursesAndBatches(access)).courses.filter(
    (course) => !course.archived,
  );
  return (
    <>
      <PageHeader title="Add batch" />
      <PageBody>
        {courses.length === 0 ? (
          <EmptyState
            title="Every batch belongs to a course"
            action={
              <ButtonLink href="/batches/courses/new">Add course</ButtonLink>
            }
          >
            There is no open course yet.
          </EmptyState>
        ) : (
          <BatchForm
            courses={courses}
            initial={{
              courseId: courses.length === 1 ? courses[0]!.id : "",
              name: "",
              startsOn: "",
              endsOn: "",
            }}
          />
        )}
      </PageBody>
    </>
  );
}

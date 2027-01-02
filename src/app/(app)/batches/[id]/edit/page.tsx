import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { listCoursesAndBatches, readBatch } from "@/modules/batches";
import { ArchiveButton } from "../../archive";
import { BatchForm, StudentViewForm } from "../../forms";

export const metadata: Metadata = { title: "Edit batch" };

export default async function EditBatchPage({
  params,
}: PageProps<"/batches/[id]/edit">) {
  const access = await requireAccess();
  const batch = await readBatch(access, (await params).id).catch(hideRefusal);
  const { courses } = await listCoursesAndBatches(access);
  return (
    <>
      <PageHeader title={batch.name} after="Edit batch" />
      <PageBody>
        <Section title="Details">
          <BatchForm
            id={batch.id}
            courses={courses.filter(
              (course) => !course.archived || course.id === batch.courseId,
            )}
            initial={{
              courseId: batch.courseId,
              name: batch.name,
              startsOn: batch.startsOn ?? "",
              endsOn: batch.endsOn ?? "",
            }}
          />
        </Section>
        <Section title="What students see">
          <StudentViewForm
            id={batch.id}
            initial={{
              showMarks: batch.showMarks ? "yes" : "no",
              groupFeedback: batch.groupFeedback,
            }}
          />
        </Section>
        <Section title={batch.archived ? "Restore" : "Archive"}>
          <ArchiveButton
            what="batch"
            id={batch.id}
            name={batch.name}
            archived={batch.archived}
          />
        </Section>
      </PageBody>
    </>
  );
}

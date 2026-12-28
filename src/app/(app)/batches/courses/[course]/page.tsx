import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { readCourse } from "@/modules/batches";
import { ArchiveButton } from "../../archive";
import { CourseForm } from "../../forms";

export const metadata: Metadata = { title: "Course" };

export default async function CoursePage({
  params,
}: PageProps<"/batches/courses/[course]">) {
  const access = await requireAccess();
  const course = await readCourse(access, (await params).course).catch(
    hideRefusal,
  );
  return (
    <>
      <PageHeader
        title={course.name}
        after={course.archived ? "Archived course" : "Course"}
      />
      <PageBody>
        <Section title="Name">
          <CourseForm id={course.id} name={course.name} />
        </Section>
        <Section title={course.archived ? "Restore" : "Archive"}>
          <ArchiveButton
            what="course"
            id={course.id}
            name={course.name}
            archived={course.archived}
          />
        </Section>
      </PageBody>
    </>
  );
}

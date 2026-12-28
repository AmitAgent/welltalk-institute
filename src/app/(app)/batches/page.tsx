import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { listCoursesAndBatches, type BatchSummary } from "@/modules/batches";
import { count, teachersText } from "./text";

export const metadata: Metadata = { title: "Batches" };

const Rows = ({ batches }: { batches: BatchSummary[] }) => (
  <RowList>
    {batches.map((batch) => (
      <PersonRow
        key={batch.id}
        name={batch.name}
        href={`/batches/${batch.id}`}
        detail={teachersText(batch.teachers)}
        end={count(batch.students, "student")}
      />
    ))}
  </RowList>
);

export default async function BatchesPage() {
  const access = await requireAccess("batches.read");
  const { courses, batches } = await listCoursesAndBatches(access);
  const open = courses.filter((course) => !course.archived);
  const archivedCourses = courses.filter((course) => course.archived);
  const archivedBatches = batches.filter((batch) => batch.archived);
  return (
    <>
      <PageHeader
        title="Batches"
        action={
          <div className="flex flex-wrap gap-12">
            {open.length > 0 && (
              <ButtonLink wide variant="secondary" href="/batches/new">
                Add batch
              </ButtonLink>
            )}
            <ButtonLink wide variant="secondary" href="/batches/courses/new">
              Add course
            </ButtonLink>
          </div>
        }
      />
      <PageBody>
        {courses.length === 0 && (
          <EmptyState title="No courses yet">
            Add a course first. Then add its batches, teachers and students.
          </EmptyState>
        )}
        {open.map((course) => {
          const mine = batches.filter(
            (batch) => batch.courseId === course.id && !batch.archived,
          );
          return (
            <Section
              key={course.id}
              title={course.name}
              end={
                <TextLink href={`/batches/courses/${course.id}`}>
                  Edit course
                </TextLink>
              }
            >
              {mine.length > 0 ? (
                <Rows batches={mine} />
              ) : (
                <p className="text-ink-muted">No open batches.</p>
              )}
            </Section>
          );
        })}
        {archivedBatches.length > 0 && (
          <Section title="Archived batches">
            <Rows batches={archivedBatches} />
          </Section>
        )}
        {archivedCourses.length > 0 && (
          <Section title="Archived courses">
            <RowList>
              {archivedCourses.map((course) => (
                <PersonRow
                  key={course.id}
                  name={course.name}
                  href={`/batches/courses/${course.id}`}
                />
              ))}
            </RowList>
          </Section>
        )}
      </PageBody>
    </>
  );
}

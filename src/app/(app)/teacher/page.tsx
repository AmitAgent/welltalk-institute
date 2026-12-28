import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { listTaughtBatches } from "@/modules/batches";
import { count } from "../batches/text";

export const metadata: Metadata = { title: "Today" };

export default async function TeacherHome() {
  const access = await requireAccess("home.teacher");
  const batches = await listTaughtBatches(access);
  const students = new Set(
    batches.flatMap((batch) => batch.students.map((student) => student.id)),
  ).size;
  return (
    <>
      <PageHeader
        title={
          batches.length === 0
            ? "You have no batches yet"
            : `You have ${count(students, "student")} in ${count(batches.length, "batch", "batches")}`
        }
        before={access.name}
      />
      <PageBody>
        {batches.length === 0 ? (
          <EmptyState title="Your sign-in works">
            Your batches appear here when the Director adds you to one.
          </EmptyState>
        ) : (
          <Section title="Your batches">
            <RowList>
              {batches.map((batch) => (
                <PersonRow
                  key={batch.id}
                  name={batch.name}
                  href={`/teacher/batches/${batch.id}`}
                  detail={batch.courseName}
                  end={count(batch.students.length, "student")}
                />
              ))}
            </RowList>
          </Section>
        )}
        <p className="text-ink-muted">
          Activities, notes and feedback are not built yet.
        </p>
      </PageBody>
    </>
  );
}

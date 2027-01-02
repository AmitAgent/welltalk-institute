import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { readTaughtBatch } from "@/modules/batches";
import { count, teachersText } from "../../../batches/text";

export const metadata: Metadata = { title: "Batch" };

export default async function TaughtBatchPage({
  params,
}: PageProps<"/teacher/batches/[id]">) {
  const access = await requireAccess();
  const batch = await readTaughtBatch(access, (await params).id).catch(
    hideRefusal,
  );
  return (
    <>
      <PageHeader
        title={batch.name}
        before={batch.courseName}
        after={teachersText(batch.teachers)}
      />
      <PageBody>
        <Section title={count(batch.students.length, "student")}>
          {batch.students.length === 0 ? (
            <EmptyState title="Nobody is in this batch yet">
              Students appear here when the Director adds them.
            </EmptyState>
          ) : (
            <RowList>
              {batch.students.map((student) => (
                <PersonRow
                  key={student.id}
                  name={student.name}
                  href={`/teacher/students/${student.id}`}
                />
              ))}
            </RowList>
          )}
        </Section>
      </PageBody>
    </>
  );
}

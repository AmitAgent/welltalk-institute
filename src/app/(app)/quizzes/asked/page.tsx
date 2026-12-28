import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { dayText } from "@/lib/dates";
import { listTaughtBatches } from "@/modules/batches";
import { listOral } from "@/modules/quizzes/oral";
import { count } from "../../batches/text";
import { OralForm, WithdrawOral } from "../forms";
import { RESULT_TEXT } from "../text";

export const metadata: Metadata = { title: "Asked in class" };

export default async function AskedPage({
  searchParams,
}: PageProps<"/quizzes/asked">) {
  const access = await requireAccess("quizzes.manage");
  const batches = await listTaughtBatches(access);
  const { batch: asked } = await searchParams;
  const batch = batches.find((one) => one.id === asked) ?? batches[0];
  if (!batch)
    return (
      <>
        <PageHeader title="Questions asked in class" />
        <PageBody>
          <EmptyState title="You have no batches">
            The Director adds you to one.
          </EmptyState>
        </PageBody>
      </>
    );
  const records = await listOral(access, batch.id);
  return (
    <>
      <PageHeader
        title={
          records.length === 0
            ? "Nothing recorded yet"
            : `${count(records.length, "question")} asked in class`
        }
        before={batch.name}
      />
      <PageBody>
        <Section title="Record one">
          <OralForm
            key={batch.id}
            batchId={batch.id}
            students={batch.students}
            topics={[...new Set(records.map((record) => record.topic))]}
          />
          <p className="text-ink-muted">
            Only teachers of this batch see it. It is not a mark and not part of
            any quiz.
          </p>
        </Section>
        {records.length > 0 && (
          <Section title="Recorded">
            <ul className="divide-y divide-line border-y border-line">
              {records.map((record) => (
                <li
                  key={record.id}
                  className="flex flex-col gap-8 py-12 [overflow-wrap:anywhere]"
                >
                  <div>
                    <strong>{record.studentName}</strong>
                    <p className={record.withdrawnReason ? "line-through" : ""}>
                      {record.topic}: {RESULT_TEXT[record.result]}
                    </p>
                    {record.question && <p>{record.question}</p>}
                    <p className="text-ink-muted">
                      {dayText(record.askedOn)}, asked by {record.askedBy}
                    </p>
                    {record.withdrawnReason && (
                      <p>Struck out: {record.withdrawnReason}</p>
                    )}
                  </div>
                  {!record.withdrawnReason && (
                    <WithdrawOral batchId={batch.id} id={record.id} />
                  )}
                </li>
              ))}
            </ul>
          </Section>
        )}
        {batches.length > 1 && (
          <Section title="Other batches">
            <RowList>
              {batches
                .filter((one) => one.id !== batch.id)
                .map((one) => (
                  <PersonRow
                    key={one.id}
                    name={one.name}
                    href={`/quizzes/asked?batch=${one.id}`}
                  />
                ))}
            </RowList>
          </Section>
        )}
      </PageBody>
    </>
  );
}

import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { listOwnBatches } from "@/modules/batches";
import { count, teachersText } from "../batches/text";

export const metadata: Metadata = { title: "Home" };

export default async function StudentHome() {
  const access = await requireAccess("home.student");
  const batches = await listOwnBatches(access);
  return (
    <>
      <PageHeader
        title={
          batches.length === 0
            ? "You are not in a batch yet"
            : `You are in ${count(batches.length, "batch", "batches")}`
        }
        before={access.name}
      />
      <PageBody>
        {batches.length === 0 ? (
          <EmptyState title="Your sign-in works">
            Your batch appears here when your institute adds you to one.
          </EmptyState>
        ) : (
          <Section title={batches.length === 1 ? "Your batch" : "Your batches"}>
            <RowList>
              {batches.map((batch) => (
                <PersonRow
                  key={batch.id}
                  name={batch.name}
                  detail={`${batch.courseName}. ${batch.teachers.length > 0 ? `With ${teachersText(batch.teachers)}` : "No teacher yet"}.`}
                />
              ))}
            </RowList>
          </Section>
        )}
        <p className="text-ink-muted">
          Activities and feedback from your teacher are not built yet.
        </p>
      </PageBody>
    </>
  );
}

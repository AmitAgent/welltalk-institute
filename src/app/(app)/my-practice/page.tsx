import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { EmptyState } from "@/components/ui/states";
import { listOwnPractice } from "@/modules/practice/student";
import { count } from "../batches/text";
import { AssignedRows, TaskRows, TryRows } from "./rows";

export const metadata: Metadata = { title: "Practice" };

export default async function MyPracticePage() {
  const access = await requireAccess("practice.do");
  const { assigned, choose, history } = await listOwnPractice(access);
  const todo = assigned.filter((task) => !task.done).length;
  return (
    <>
      <PageHeader
        title={
          todo > 0
            ? `${count(todo, "practice", "practices")} from your teacher`
            : choose.length > 0
              ? "Choose something to practise"
              : "Nothing to practise now"
        }
        before="Practice"
      />
      <PageBody>
        {assigned.length === 0 && choose.length === 0 && (
          <EmptyState title="No practice yet">
            It appears here when your teacher adds some.
          </EmptyState>
        )}
        {assigned.length > 0 && (
          <Section title="From your teacher">
            <AssignedRows tasks={assigned} />
          </Section>
        )}
        {choose.length > 0 && (
          <Section title="Choose for yourself">
            <TaskRows tasks={choose} />
          </Section>
        )}
        {history.length > 0 && (
          <Section title="What you did">
            <TryRows tries={history} />
          </Section>
        )}
      </PageBody>
    </>
  );
}

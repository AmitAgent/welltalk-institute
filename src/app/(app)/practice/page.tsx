import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { listTasks, type Task } from "@/modules/practice";
import { count } from "../batches/text";
import { PRACTICE_KIND_TEXT } from "./text";

export const metadata: Metadata = { title: "Practice" };

const Rows = ({ tasks }: { tasks: Task[] }) => (
  <RowList>
    {tasks.map((task) => (
      <PersonRow
        key={task.id}
        name={task.title}
        href={`/practice/${task.id}`}
        detail={`${task.topic}. ${PRACTICE_KIND_TEXT[task.kind]}, ${count(task.items.length, "question")}.`}
        end={task.opened && <Badge>Offered to all</Badge>}
      />
    ))}
  </RowList>
);

export default async function PracticePage({
  searchParams,
}: PageProps<"/practice">) {
  const access = await requireAccess("practice.manage");
  const { course: asked } = await searchParams;
  const { courses, course, tasks } = await listTasks(
    access,
    typeof asked === "string" ? asked : undefined,
  ).catch(hideRefusal);
  const current = tasks.filter((task) => !task.archived);
  const archived = tasks.filter((task) => task.archived);
  return (
    <>
      <PageHeader
        title={
          current.length === 0
            ? "No practice yet"
            : `${count(current.length, "practice", "practices")} ready`
        }
        before={course ? `Practice, ${course.name}` : "Practice"}
        action={
          course && (
            <ButtonLink
              wide
              variant="secondary"
              href={`/practice/new?course=${course.id}`}
            >
              New practice
            </ButtonLink>
          )
        }
      />
      <PageBody>
        {!course && (
          <EmptyState title="You have no batches">
            Practice belongs to a course you teach.
          </EmptyState>
        )}
        {course && current.length === 0 && (
          <EmptyState title="Write the first practice">
            Students do it between classes. You write the answers, so it works
            without AI.
          </EmptyState>
        )}
        {current.length > 0 && <Rows tasks={current} />}
        {archived.length > 0 && (
          <Section title="Archived">
            <Rows tasks={archived} />
          </Section>
        )}
        {courses.length > 1 && (
          <Section title="Other courses">
            <RowList>
              {courses
                .filter((one) => one.id !== course?.id)
                .map((one) => (
                  <PersonRow
                    key={one.id}
                    name={one.name}
                    href={`/practice?course=${one.id}`}
                  />
                ))}
            </RowList>
          </Section>
        )}
      </PageBody>
    </>
  );
}

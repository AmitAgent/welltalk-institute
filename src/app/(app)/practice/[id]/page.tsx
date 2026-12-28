import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { dayText } from "@/lib/dates";
import { readTask } from "@/modules/practice";
import {
  ArchivePractice,
  AssignForm,
  EndAssignment,
  OpenPractice,
} from "../forms";
import { PRACTICE_KIND_TEXT, practiceCountText } from "../text";

export const metadata: Metadata = { title: "Practice" };

export default async function PracticeTaskPage({
  params,
}: PageProps<"/practice/[id]">) {
  const access = await requireAccess("practice.manage");
  const task = await readTask(access, (await params).id).catch(hideRefusal);
  const names = new Map(
    task.batches.flatMap((batch) =>
      batch.students.map((student) => [student.id, student.name]),
    ),
  );
  return (
    <>
      <PageHeader
        title={task.title}
        before={`${task.topic}. ${PRACTICE_KIND_TEXT[task.kind]}`}
        after={
          task.archived
            ? "Archived"
            : task.opened
              ? "Every student of the course can choose it"
              : "Only students you give it to can see it"
        }
        action={
          !task.archived && (
            <ButtonLink
              wide
              variant="secondary"
              href={`/practice/${task.id}/edit`}
            >
              Edit
            </ButtonLink>
          )
        }
      />
      <PageBody>
        {!task.archived && task.batches.length > 0 && (
          <Section title="Give it to students">
            <AssignForm id={task.id} batches={task.batches} />
            <OpenPractice
              id={task.id}
              opened={task.opened}
              course="the course"
            />
          </Section>
        )}
        {task.assignments.length > 0 && (
          <Section title="Given to">
            <ul className="divide-y divide-line border-y border-line">
              {task.assignments.map((one) => (
                <li
                  key={one.id}
                  className="flex items-center justify-between gap-16 py-12"
                >
                  <p className="[overflow-wrap:anywhere]">
                    <strong>
                      {one.studentId
                        ? (names.get(one.studentId) ?? "A former student")
                        : `Everyone in ${one.batchName}`}
                    </strong>
                    <br />
                    <span className="text-ink-muted">
                      By {one.by}
                      {one.dueOn && `, until ${dayText(one.dueOn)}`}
                      {one.note && `. ${one.note}`}
                    </span>
                  </p>
                  <div className="flex-none">
                    <EndAssignment id={task.id} assignmentId={one.id} />
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        )}
        <Section title="Handed in">
          {task.attempts.length === 0 ? (
            <p>Nobody in your batches yet.</p>
          ) : (
            <RowList>
              {task.attempts.map((one) => (
                <PersonRow
                  key={one.id}
                  name={one.studentName}
                  href={`/practice/tries/${one.id}`}
                  detail={`${dayText(one.day)}. ${practiceCountText(one.counts)}.`}
                />
              ))}
            </RowList>
          )}
        </Section>
        <Section title="The questions">
          <ol className="flex max-w-[40rem] list-decimal flex-col gap-16 pl-24 [overflow-wrap:anywhere]">
            {task.items.map((item) => (
              <li key={item.id}>
                <p className="whitespace-pre-wrap">
                  {item.prompt || "Build a sentence"}
                </p>
                {item.choices && <p>Choices: {item.choices.join(" / ")}</p>}
                {item.accepted.length > 0 && (
                  <p>
                    <strong>{item.accepted.join(" / ")}</strong>
                  </p>
                )}
                {item.example && <p>Example: {item.example}</p>}
                {item.explanation && (
                  <p className="text-ink-muted">{item.explanation}</p>
                )}
              </li>
            ))}
          </ol>
        </Section>
        <Section title={task.archived ? "Restore" : "Put away"}>
          <ArchivePractice id={task.id} archived={task.archived} />
        </Section>
      </PageBody>
    </>
  );
}

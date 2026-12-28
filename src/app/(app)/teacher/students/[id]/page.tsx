import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { TextLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { readStudentHistory } from "@/modules/evaluations/history";
import { Note, Version } from "../../../activities/[id]/feedback/versions";
import { kindAndDay } from "../../../activities/text";
import { count } from "../../../batches/text";

export const metadata: Metadata = { title: "Student" };

export default async function StudentHistoryPage({
  params,
}: PageProps<"/teacher/students/[id]">) {
  const access = await requireAccess();
  const studentId = (await params).id;
  const { name, entries } = await readStudentHistory(access, studentId).catch(
    hideRefusal,
  );
  return (
    <>
      <PageHeader
        title={name}
        before="Only for teachers of this student's batches"
        after={`${count(entries.length, "activity", "activities")} in your batches`}
      />
      <PageBody>
        <p>
          <TextLink href={`/teacher/students/${studentId}/growth`}>
            Growth: quizzes, practice and next steps
          </TextLink>
        </p>
        {entries.length === 0 && (
          <EmptyState title="Nothing yet">
            Notes and feedback appear here after the first activity.
          </EmptyState>
        )}
        {entries.map(({ activity, absent, items }) => (
          <Section
            key={activity.id}
            title={activity.title}
            end={
              <TextLink href={`/activities/${activity.id}`}>
                Open
                <span className="sr-only"> {activity.title}</span>
              </TextLink>
            }
          >
            <p className="text-ink-muted">
              {kindAndDay(activity)}. {activity.batchName}.
            </p>
            {items.length === 0 && (
              <p>{absent ? "Absent." : "No note was written."}</p>
            )}
            {items.map((item) => (
              <div
                key={item.evaluationId}
                className="flex flex-col gap-12 rounded-panel border border-line bg-surface p-16"
              >
                <h3 className="font-text text-16">
                  {item.group
                    ? `About the whole group, ${item.group}`
                    : `About ${name}`}
                </h3>
                {item.notes.map((note) => (
                  <Note key={note.id} note={note} />
                ))}
                {item.feedback.length === 0 ? (
                  <p>No feedback yet.</p>
                ) : (
                  <ol className="divide-y divide-line border-t border-line">
                    {item.feedback.toReversed().map((version) => (
                      <Version
                        key={version.id}
                        version={version}
                        note={item.notes.find((n) => n.id === version.noteId)!}
                      />
                    ))}
                  </ol>
                )}
              </div>
            ))}
          </Section>
        ))}
      </PageBody>
    </>
  );
}

import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { listActivities } from "@/modules/activities";
import { listTaughtBatches } from "@/modules/batches";
import { kindAndDay } from "../activities/text";
import { count } from "../batches/text";

export const metadata: Metadata = { title: "Today" };

const SHOWN = 5;

export default async function TeacherHome() {
  const access = await requireAccess("home.teacher");
  const batches = await listTaughtBatches(access);
  const activities = (await listActivities(access)).filter((a) => !a.archived);
  const running = activities.filter((a) => a.status === "in_progress");
  const next = activities
    .filter((a) => a.status === "draft" || a.status === "ready")
    .reverse()
    .slice(0, SHOWN);
  const newActivity = (
    <ButtonLink wide variant="secondary" href="/activities/new">
      New activity
    </ButtonLink>
  );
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
        action={batches.length > 0 && newActivity}
        actionAfterMain={running.length > 0}
      />
      <PageBody>
        {running.map((activity) => (
          <section
            key={activity.id}
            aria-label={activity.title}
            className="flex flex-col gap-16 rounded-panel border border-line bg-surface p-16 tablet:p-24"
          >
            <div className="flex flex-col gap-4">
              <p className="text-ink-muted">
                {activity.batchName}, in progress
              </p>
              <h2 className="text-28 [overflow-wrap:anywhere]">
                {activity.title}
              </h2>
              <p>
                {kindAndDay(activity)}. {count(activity.people, "student")}.
              </p>
            </div>
            <div>
              <ButtonLink wide size="large" href={`/activities/${activity.id}`}>
                Open
              </ButtonLink>
            </div>
          </section>
        ))}
        {running.length > 0 && (
          <div className="tablet:hidden">{newActivity}</div>
        )}
        {next.length > 0 && (
          <Section
            title="Next in class"
            end={<TextLink href="/activities">See all</TextLink>}
          >
            <RowList>
              {next.map((activity) => (
                <PersonRow
                  key={activity.id}
                  name={activity.title}
                  href={`/activities/${activity.id}`}
                  detail={`${kindAndDay(activity)}. ${activity.batchName}.`}
                />
              ))}
            </RowList>
          </Section>
        )}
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
        <p className="text-ink-muted">Notes and feedback are not built yet.</p>
      </PageBody>
    </>
  );
}

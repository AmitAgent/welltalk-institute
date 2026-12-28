import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { Ticks } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/states";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { listActivities, type ActivitySummary } from "@/modules/activities";
import { listTaughtBatches } from "@/modules/batches";
import { kindAndDay, progressOf, stepOf } from "../activities/text";
import { NewAnnouncements } from "../announcements/list";
import { count } from "../batches/text";
import { UnsentNotes } from "../device-notes";

export const metadata: Metadata = { title: "Today" };

const SHOWN = 5;

/** One button that goes on where the teacher stopped. */
function Continue({ activity }: { activity: ActivitySummary }) {
  const { noted, total } = progressOf(activity.targets);
  const left = total > 0 && noted < total;
  return (
    <>
      {total > 0 && (
        <Ticks
          done={noted}
          total={total}
          text={`${noted} of ${total} notes written`}
        />
      )}
      <div>
        <ButtonLink
          wide
          size="large"
          href={
            left
              ? `/activities/${activity.id}/notes`
              : `/activities/${activity.id}`
          }
        >
          {left ? (noted > 0 ? "Continue" : "Write notes") : "Open"}
        </ButtonLink>
      </div>
    </>
  );
}

export default async function TeacherHome() {
  const access = await requireAccess("home.teacher");
  const [batches, all] = await Promise.all([
    listTaughtBatches(access),
    listActivities(access),
  ]);
  const activities = all.filter((a) => !a.archived);
  const started = activities.filter(
    (a) => a.status === "in_progress" || a.status === "completed",
  );
  // Completed ones too, for as long as someone waits for a note.
  const running = started.filter((a) => {
    const { noted, total } = progressOf(a.targets);
    return a.status === "in_progress" || (a.hasNotes && noted < total);
  });
  const toShare = started
    .map((activity) => ({
      activity,
      waiting: activity.targets.filter((target) =>
        ["noted", "draft"].includes(stepOf(target)),
      ),
    }))
    .filter(({ waiting }) => waiting.length > 0);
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
        <UnsentNotes owner={access.membershipId} />
        {running.map((activity) => (
          <section
            key={activity.id}
            aria-label={activity.title}
            className="flex flex-col gap-16 rounded-panel border border-line bg-surface p-16 tablet:p-24"
          >
            <div className="flex flex-col gap-4">
              <p className="text-ink-muted">
                {activity.batchName},{" "}
                {activity.status === "completed"
                  ? "notes missing"
                  : "in progress"}
              </p>
              <h2 className="text-28 [overflow-wrap:anywhere]">
                {activity.title}
              </h2>
              <p>
                {kindAndDay(activity)}. {count(activity.people, "student")}.
              </p>
            </div>
            <Continue activity={activity} />
          </section>
        ))}
        {running.length > 0 && (
          <div className="tablet:hidden">{newActivity}</div>
        )}
        <NewAnnouncements access={access} />
        {toShare.length > 0 && (
          <Section title="Feedback to share">
            <RowList>
              {toShare.map(({ activity, waiting }) => (
                <PersonRow
                  key={activity.id}
                  name={activity.title}
                  href={`/activities/${activity.id}/feedback/${waiting[0]!.state!.id}`}
                  detail={`${kindAndDay(activity)}. ${activity.batchName}.`}
                  end={`${waiting.length} waiting`}
                />
              ))}
            </RowList>
          </Section>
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
      </PageBody>
    </>
  );
}

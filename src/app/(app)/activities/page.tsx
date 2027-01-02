import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { listActivities, type ActivitySummary } from "@/modules/activities";
import { listTaughtBatches } from "@/modules/batches";
import { count } from "../batches/text";
import { UnsentNotes } from "../device-notes";
import { kindAndDay, STATUS_TEXT } from "./text";

export const metadata: Metadata = { title: "Activities" };

const Rows = ({ activities }: { activities: ActivitySummary[] }) => (
  <RowList>
    {activities.map((activity) => (
      <PersonRow
        key={activity.id}
        name={activity.title}
        href={`/activities/${activity.id}`}
        detail={`${kindAndDay(activity)}. ${activity.batchName}, ${count(activity.people, "student")}.`}
        end={activity.status === "draft" && STATUS_TEXT.draft}
      />
    ))}
  </RowList>
);

export default async function ActivitiesPage() {
  const access = await requireAccess("activities.manage");
  const activities = await listActivities(access);
  const batches = await listTaughtBatches(access);
  const open = activities.filter((activity) => !activity.archived);
  const planned = open
    .filter((a) => a.status === "draft" || a.status === "ready")
    .reverse();
  const groups = [
    ["In progress", open.filter((a) => a.status === "in_progress")],
    ["Planned", planned],
    ["Completed", open.filter((a) => a.status === "completed")],
    ["Archived", activities.filter((a) => a.archived)],
  ] as const;
  return (
    <>
      <PageHeader
        title={
          open.length === 0
            ? "No activities yet"
            : count(open.length, "activity", "activities")
        }
        action={
          batches.length > 0 && (
            <ButtonLink wide variant="secondary" href="/activities/new">
              New activity
            </ButtonLink>
          )
        }
      />
      <PageBody>
        <UnsentNotes owner={access.membershipId} />
        {batches.length === 0 && (
          <EmptyState title="You have no batches">
            An activity belongs to a batch. You can add one when the Director
            adds you to a batch.
          </EmptyState>
        )}
        {batches.length > 0 && activities.length === 0 && (
          <EmptyState title="Plan the first one">
            A debate, a story, a role-play: any speaking activity, in your own
            words. The students of the batch are put on its list.
          </EmptyState>
        )}
        {groups.map(
          ([title, some]) =>
            some.length > 0 && (
              <Section key={title} title={title}>
                <Rows activities={some} />
              </Section>
            ),
        )}
      </PageBody>
    </>
  );
}

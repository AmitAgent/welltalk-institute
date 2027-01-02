import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { readActivity } from "@/modules/activities";
import { PeopleForm } from "../../forms";

export const metadata: Metadata = { title: "Who took part" };

export default async function ActivityPeoplePage({
  params,
}: PageProps<"/activities/[id]/people">) {
  const access = await requireAccess();
  const activity = await readActivity(access, (await params).id).catch(
    hideRefusal,
  );
  if (activity.archived || activity.people.length === 0) notFound();
  const grouped = activity.mode === "group";
  return (
    <>
      <PageHeader
        title={grouped ? "Groups and presenters" : "Who took part"}
        before={activity.title}
        after={activity.batchName}
      />
      <PageBody>
        <PeopleForm
          id={activity.id}
          grouped={grouped}
          groups={activity.groups}
          people={activity.people}
        />
      </PageBody>
    </>
  );
}

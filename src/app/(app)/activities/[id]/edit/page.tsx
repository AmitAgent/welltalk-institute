import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { readActivity, TYPE_SUGGESTIONS } from "@/modules/activities";
import { ActivityForm, PutAwayButton } from "../../forms";
import { valuesOfActivity } from "../../values";

export const metadata: Metadata = { title: "Edit activity" };

export default async function EditActivityPage({
  params,
}: PageProps<"/activities/[id]/edit">) {
  const access = await requireAccess();
  const activity = await readActivity(access, (await params).id).catch(
    hideRefusal,
  );
  return (
    <>
      <PageHeader
        title={activity.title}
        before={activity.batchName}
        after={activity.archived ? "Archived" : "Edit"}
      />
      <PageBody>
        {!activity.archived && (
          <ActivityForm
            id={activity.id}
            suggestions={TYPE_SUGGESTIONS}
            initial={valuesOfActivity(activity)}
          />
        )}
        <Section title={activity.archived ? "Restore" : "Put away"}>
          <PutAwayButton
            id={activity.id}
            archived={activity.archived}
            hasNotes={activity.hasNotes}
          />
        </Section>
      </PageBody>
    </>
  );
}

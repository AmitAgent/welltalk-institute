import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { dayText } from "@/lib/dates";
import { today } from "@/lib/today";
import {
  listActivities,
  readActivity,
  TYPE_SUGGESTIONS,
} from "@/modules/activities";
import { listTaughtBatches } from "@/modules/batches";
import { ActivityForm } from "../forms";
import { valuesOfActivity } from "../values";

export const metadata: Metadata = { title: "New activity" };

const SHOWN = 5;

export default async function NewActivityPage({
  searchParams,
}: PageProps<"/activities/new">) {
  const access = await requireAccess("activities.manage");
  const batches = await listTaughtBatches(access);
  if (batches.length === 0) notFound();
  const { from } = await searchParams;
  const source =
    typeof from === "string"
      ? await readActivity(access, from).catch(hideRefusal)
      : null;
  const earlier = source ? [] : (await listActivities(access)).slice(0, SHOWN);
  return (
    <>
      <PageHeader
        title="New activity"
        after={
          source
            ? `Copied from ${source.title}. Groups and notes are not copied.`
            : undefined
        }
      />
      <PageBody>
        <ActivityForm
          key={source?.id}
          batches={batches.map(({ id, name }) => ({ id, name }))}
          suggestions={TYPE_SUGGESTIONS}
          initial={{
            ...(source
              ? valuesOfActivity(source)
              : {
                  title: "",
                  type: "",
                  instructions: "",
                  mode: "individual",
                  criteria: "",
                  maxMark: "10",
                  showMarks: "no",
                }),
            batchId: source?.batchId ?? batches[0]!.id,
            heldOn: today(),
          }}
        />
        {earlier.length > 0 && (
          <Section title="Or start from an earlier one">
            <RowList>
              {earlier.map((activity) => (
                <PersonRow
                  key={activity.id}
                  name={activity.title}
                  href={`/activities/new?from=${activity.id}`}
                  detail={`${activity.type}, ${dayText(activity.heldOn)}`}
                />
              ))}
            </RowList>
          </Section>
        )}
      </PageBody>
    </>
  );
}

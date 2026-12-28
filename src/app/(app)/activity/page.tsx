import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { momentText } from "@/lib/today";
import { listActivity } from "@/modules/audit/activity";
import { ACTION_TEXT, asSentence, fieldsText } from "./text";

export const metadata: Metadata = { title: "Activity log" };

export default async function ActivityPage({
  searchParams,
}: PageProps<"/activity">) {
  const access = await requireAccess("activity.read");
  const { before } = await searchParams;
  const { entries, next } = await listActivity(
    access,
    typeof before === "string" ? before : undefined,
  ).catch(hideRefusal);
  return (
    <>
      <PageHeader
        title="Activity log"
        after="Who changed what, and when. Nobody can edit it."
      />
      <PageBody>
        {entries.length === 0 ? (
          <EmptyState title="Nothing here yet">
            Changes to people, batches and consent appear here.
          </EmptyState>
        ) : (
          <RowList>
            {entries.map((entry) => {
              const fields = fieldsText(entry.action, entry.changedFields);
              return (
                <PersonRow
                  key={entry.id}
                  name={ACTION_TEXT[entry.action] ?? entry.action}
                  detail={`${asSentence(`${entry.about}${fields ? `: ${fields}` : ""}`)} ${entry.actor ? `By ${entry.actor}` : "On the server"}, ${momentText(entry.at)}.`}
                />
              );
            })}
          </RowList>
        )}
        <div className="flex flex-wrap gap-12">
          {before && (
            <ButtonLink variant="secondary" href="/activity">
              Newest
            </ButtonLink>
          )}
          {next && (
            <ButtonLink variant="secondary" href={`/activity?before=${next}`}>
              Older
            </ButtonLink>
          )}
        </div>
      </PageBody>
    </>
  );
}

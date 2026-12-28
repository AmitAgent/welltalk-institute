import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { Facts } from "@/components/ui/facts";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { today } from "@/lib/today";
import { readActivity, type Participant } from "@/modules/activities";
import { count } from "../../batches/text";
import { StatusButton, UpdateListButton } from "../forms";
import { kindAndDay, STATUS_TEXT } from "../text";

export const metadata: Metadata = { title: "Activity" };

const People = ({ people }: { people: Participant[] }) => (
  <RowList>
    {people.map((person) => (
      <PersonRow
        key={person.id}
        name={person.name}
        end={person.absent ? "Absent" : person.presenter && "Presenter"}
      />
    ))}
  </RowList>
);

export default async function ActivityPage({
  params,
}: PageProps<"/activities/[id]">) {
  const access = await requireAccess();
  const activity = await readActivity(access, (await params).id).catch(
    hideRefusal,
  );
  const { id, status, people, groups, listIsOld } = activity;
  const planned = status === "draft" || status === "ready";
  const grouped = activity.mode === "group";
  const without = people.filter((person) => !person.groupId);
  const old = listIsOld.toAdd + listIsOld.toRemove > 0;
  return (
    <>
      <PageHeader
        title={activity.title}
        before={`${activity.batchName}, ${STATUS_TEXT[status].toLowerCase()}`}
        after={kindAndDay(activity)}
        action={
          <ButtonLink wide variant="secondary" href={`/activities/${id}/edit`}>
            {activity.archived ? "Restore" : "Edit activity"}
          </ButtonLink>
        }
      />
      <PageBody>
        {activity.archived ? (
          <EmptyState title="This activity is archived">
            Nothing in it can change until you restore it.
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-12 tablet:flex-row tablet:flex-wrap">
            {planned && activity.heldOn > today() && (
              <p className="w-full">
                You can start it on its day. Until then the list follows the
                batch.
              </p>
            )}
            {planned && activity.heldOn <= today() && (
              <div className="tablet:w-auto">
                <StatusButton id={id} to="in_progress" main />
              </div>
            )}
            {status === "draft" && (
              <div className="tablet:w-auto">
                <StatusButton id={id} to="ready" />
              </div>
            )}
            {status === "in_progress" && (
              <div className="tablet:w-auto">
                <StatusButton id={id} to="completed" />
              </div>
            )}
            {status === "completed" && (
              <div className="tablet:w-auto">
                <StatusButton id={id} to="in_progress" text="Open again" />
              </div>
            )}
          </div>
        )}
        <Section
          title={count(people.length, "student")}
          end={
            !activity.archived &&
            people.length > 0 && (
              <TextLink href={`/activities/${id}/people`}>
                {grouped ? "Groups and absences" : "Mark absences"}
              </TextLink>
            )
          }
        >
          {old && !activity.archived && (
            <EmptyState
              title="The batch has changed since this list was made"
              action={<UpdateListButton id={id} />}
            >
              {[
                listIsOld.toAdd > 0 &&
                  `${count(listIsOld.toAdd, "student")} of the batch on that day ${listIsOld.toAdd === 1 ? "is" : "are"} missing here.`,
                listIsOld.toRemove > 0 &&
                  `${count(listIsOld.toRemove, "student")} here ${listIsOld.toRemove === 1 ? "was" : "were"} not in the batch on that day.`,
              ]
                .filter(Boolean)
                .join(" ")}
            </EmptyState>
          )}
          {people.length === 0 ? (
            <EmptyState title="Nobody is on the list">
              Nobody is in the batch on that day.
            </EmptyState>
          ) : grouped ? (
            <>
              {groups.map((group) => (
                <div key={group.id} className="flex flex-col gap-8">
                  <h3 className="text-18">{group.name}</h3>
                  <People
                    people={people.filter((p) => p.groupId === group.id)}
                  />
                </div>
              ))}
              {without.length > 0 && (
                <div className="flex flex-col gap-8">
                  <h3 className="text-18">No group yet</h3>
                  <People people={without} />
                </div>
              )}
            </>
          ) : (
            <People people={people} />
          )}
        </Section>
        <Section
          title="Details"
          end={
            <TextLink href={`/activities/new?from=${id}`}>
              Use it again
            </TextLink>
          }
        >
          <Facts
            facts={[
              ["Instructions", activity.instructions ?? "None"],
              [
                "What you look at",
                activity.criteria.length > 0
                  ? activity.criteria.join(", ")
                  : "Nothing chosen",
              ],
              [
                "Marks",
                activity.maxMark ? `Out of ${activity.maxMark}` : "No marks",
              ],
            ]}
          />
        </Section>
      </PageBody>
    </>
  );
}

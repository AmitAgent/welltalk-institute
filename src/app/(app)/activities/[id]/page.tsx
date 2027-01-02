import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Facts } from "@/components/ui/facts";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/states";
import { today } from "@/lib/today";
import {
  readActivity,
  type Participant,
  type TargetState,
} from "@/modules/activities";
import { count } from "../../batches/text";
import { StatusButton, UpdateListButton } from "../forms";
import {
  kindAndDay,
  progressOf,
  STATUS_TEXT,
  STEP_TEXT,
  stepOf,
} from "../text";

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

/** Leads to the next thing to do: the note first, then its feedback. */
function Target({
  activityId,
  archived,
  target,
}: {
  activityId: string;
  archived: boolean;
  target: TargetState;
}) {
  const { state, kind, id } = target;
  const step = stepOf(target);
  const noted = state && state.noteVersion > 0;
  return (
    <PersonRow
      name={target.name}
      detail={target.detail}
      href={
        noted
          ? `/activities/${activityId}/feedback/${state.id}`
          : archived
            ? undefined
            : `/activities/${activityId}/notes?for=${kind}:${id}`
      }
      end={
        <Badge
          tone={
            step === "shared"
              ? "approved"
              : step === "draft"
                ? "draft"
                : "neutral"
          }
        >
          {step === "no_note" && !target.expected
            ? "Optional"
            : STEP_TEXT[step]}
        </Badge>
      }
    />
  );
}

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
  const absent = people.filter((person) => person.absent);
  const { total, noted, shared } = progressOf(activity.targets);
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
            {!planned && total > 0 && (
              <ButtonLink
                wide
                variant={noted < total ? "primary" : "secondary"}
                href={`/activities/${id}/notes`}
              >
                {noted < total ? "Write notes" : "Open the notes"}
              </ButtonLink>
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
          title={
            planned || total === 0
              ? count(people.length, "student")
              : `${noted} of ${total} notes written`
          }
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
          ) : !planned ? (
            <>
              {total > 0 && (
                <Progress
                  done={shared}
                  total={total}
                  text={`${shared} of ${total} shared`}
                />
              )}
              <RowList>
                {activity.targets.map((target) => (
                  <Target
                    key={target.id}
                    activityId={id}
                    archived={activity.archived}
                    target={target}
                  />
                ))}
              </RowList>
              {absent.length > 0 && (
                <p className="text-ink-muted">
                  Absent: {absent.map((person) => person.name).join(", ")}.
                </p>
              )}
            </>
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
                activity.maxMark
                  ? `Out of ${activity.maxMark}. ${activity.showMarks ? "Students see them with shared feedback" : "Students do not see them"}`
                  : "No marks",
              ],
            ]}
          />
        </Section>
      </PageBody>
    </>
  );
}

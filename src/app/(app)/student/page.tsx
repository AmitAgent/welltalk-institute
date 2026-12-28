import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { TextLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { dayText } from "@/lib/dates";
import { listOwnBatches } from "@/modules/batches";
import { listOwnFeedback } from "@/modules/evaluations/student";
import { readTodo } from "@/modules/todo";
import { NewAnnouncements } from "../announcements/list";
import { count, teachersText } from "../batches/text";
import { aboutText, Feedback } from "./feedback-text";
import { TodoRows } from "./todo-rows";

export const metadata: Metadata = { title: "Home" };

/** A longer next step is shown in its panel, not as a headline. */
const HEADLINE = 140;
const SHOWN = 5;
const NEW_SHOWN = 3;

export default async function StudentHome() {
  const access = await requireAccess("home.student");
  const batches = await listOwnBatches(access);
  const feedback = await listOwnFeedback(access);
  const { todos, newMaterial } = await readTodo(access);
  // The activity whose feedback came last. A student's own step comes before their group's.
  const fresh = feedback
    .filter((one) => one.activityId === feedback[0]?.activityId)
    .sort((a, b) => Number(!!a.group) - Number(!!b.group));
  // What waits to be opened is in the list. Once opened, the newest is shown here in full.
  const newest = fresh.filter((one) => one.opened);
  const waiting = feedback.filter((one) =>
    todos.some((todo) => todo.id === one.id),
  );
  const earlier = feedback.filter(
    (one) =>
      !newest.includes(one) &&
      !waiting.some((other) => other.activityId === one.activityId),
  );
  const step = fresh.find((one) => one.nextStep);
  const short = !!step && step.nextStep.length <= HEADLINE;
  return (
    <>
      <PageHeader
        title={
          short
            ? step.nextStep
            : fresh.length > 0
              ? "You have feedback from your teacher"
              : batches.length === 0
                ? "You are not in a batch yet"
                : `You are in ${count(batches.length, "batch", "batches")}`
        }
        context={batches.length === 1 ? batches[0]!.name : undefined}
        before={
          short
            ? step.group
              ? `Next step for ${step.group}`
              : "Your next step"
            : access.name
        }
        after={
          short
            ? `From ${step.approvedBy}, after ${step.title}, ${dayText(step.heldOn)}`
            : undefined
        }
      />
      <PageBody>
        {(batches.length > 0 || todos.length > 0) && (
          <Section
            title="To do"
            end={
              todos.length > SHOWN && (
                <TextLink href="/student/todo">
                  {`See all ${todos.length}`}
                </TextLink>
              )
            }
          >
            <TodoRows todos={todos.slice(0, SHOWN)} />
          </Section>
        )}
        <NewAnnouncements access={access} />
        {newest.length > 0 && (
          <Section title="Your newest feedback">
            {newest.map((one) => (
              <Feedback key={one.id} feedback={one} />
            ))}
          </Section>
        )}
        {newMaterial.length > 0 && (
          <Section
            title="New to read"
            end={<TextLink href="/learn">See all material</TextLink>}
          >
            <RowList>
              {newMaterial.slice(0, NEW_SHOWN).map((one) => (
                <PersonRow
                  key={one.id}
                  name={one.title}
                  href={`/learn/${one.id}`}
                  detail={`From ${one.by}, ${dayText(one.publishedOn)}.`}
                />
              ))}
            </RowList>
          </Section>
        )}
        {earlier.length > 0 && (
          <Section title={newest.length > 0 ? "Earlier" : "Your feedback"}>
            <RowList>
              {earlier.map((one) => (
                <PersonRow
                  key={one.id}
                  name={one.title}
                  href={`/student/feedback/${one.id}`}
                  detail={`${aboutText(one)}. ${dayText(one.heldOn)}.`}
                />
              ))}
            </RowList>
          </Section>
        )}
        {batches.length === 0 ? (
          feedback.length === 0 && (
            <EmptyState title="Your sign-in works">
              Your batch appears here when your institute adds you to one.
            </EmptyState>
          )
        ) : (
          <>
            <Section
              title={batches.length === 1 ? "Your batch" : "Your batches"}
            >
              <RowList>
                {batches.map((batch) => (
                  <PersonRow
                    key={batch.id}
                    name={batch.name}
                    detail={`${batch.courseName}. ${batch.teachers.length > 0 ? `With ${teachersText(batch.teachers)}` : "No teacher yet"}.`}
                  />
                ))}
              </RowList>
            </Section>
          </>
        )}
      </PageBody>
    </>
  );
}

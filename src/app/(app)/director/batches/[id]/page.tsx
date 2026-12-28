import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { dayText } from "@/lib/dates";
import { momentText } from "@/lib/today";
import { OVERVIEW_DAYS, readOverview } from "@/modules/overview";
import { count, teachersText } from "../../../batches/text";
import { batchNumbers } from "../../text";

export const metadata: Metadata = { title: "Batch in numbers" };

/** What the numbers of one batch on the overview were counted from. */
export default async function BatchNumbersPage({
  params,
}: PageProps<"/director/batches/[id]">) {
  const { id } = await params;
  const access = await requireAccess("home.director");
  const batch = (await readOverview(access)).batches.find(
    (one) => one.id === id,
  );
  if (!batch) notFound();
  const n = batchNumbers(batch);
  return (
    <>
      <PageHeader
        title={batch.name}
        before={`The last ${OVERVIEW_DAYS} days`}
        after={`${batch.courseName}. ${teachersText(batch.teachers)}. ${count(batch.students, "student")}.`}
        action={
          <ButtonLink wide variant="secondary" href={`/batches/${batch.id}`}>
            Open the batch
          </ButtonLink>
        }
      />
      <PageBody>
        <Section title={`Activities held: ${n.held}`}>
          {n.held === 0 ? (
            <p className="text-ink-muted">No activity was held.</p>
          ) : (
            <>
              <p>
                Feedback shared: {n.shared} of {n.expected}. One is expected for
                each student, or each group, who took part.
              </p>
              <RowList>
                {batch.activities.map((one) => (
                  <PersonRow
                    key={one.id}
                    name={one.title}
                    detail={dayText(one.heldOn)}
                    end={`${one.shared} of ${one.expected} shared`}
                  />
                ))}
              </RowList>
            </>
          )}
        </Section>
        <Section title={`Quizzes: ${n.quizzes}`}>
          {n.quizzes === 0 ? (
            <p className="text-ink-muted">No quiz was opened.</p>
          ) : (
            <RowList>
              {batch.quizzes.map((one) => (
                <PersonRow
                  key={one.id}
                  name={one.title}
                  detail={`Opened ${momentText(one.opensAt)}.`}
                  end={`Taken by ${one.doneBy}`}
                />
              ))}
            </RowList>
          )}
        </Section>
        <Section title={`Practice given: ${n.practice}`}>
          {n.practice === 0 ? (
            <p className="text-ink-muted">No practice was given.</p>
          ) : (
            <RowList>
              {batch.practice.map((one) => (
                <PersonRow
                  key={one.id}
                  name={one.title}
                  detail={`Given ${momentText(one.givenAt)}.`}
                  end={`Done by ${one.doneBy} of ${one.givenTo}`}
                />
              ))}
            </RowList>
          )}
        </Section>
        <div>
          <ButtonLink wide variant="secondary" href="/director">
            Back to the overview
          </ButtonLink>
        </div>
      </PageBody>
    </>
  );
}

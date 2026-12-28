import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { TextLink } from "@/components/ui/button";
import { listCoursesAndBatches, readPlace } from "@/modules/batches";
import { EndPlaceButton } from "../../../archive";
import { MoveForm, PlaceDatesForm } from "../../../forms";
import { datesText } from "../../../text";
import { kindFrom } from "../kind";

export const metadata: Metadata = { title: "Time in a batch" };

export default async function PlacePage({
  params,
}: PageProps<"/batches/[id]/[kind]/[place]">) {
  const access = await requireAccess();
  const { id, kind: word, place: placeId } = await params;
  const kind = kindFrom(word);
  const place = await readPlace(access, kind, placeId).catch(hideRefusal);
  if (place.batchId !== id) notFound();
  const ended = place.when === "before";
  const others = (await listCoursesAndBatches(access)).batches.filter(
    (batch) => !batch.archived && batch.id !== id,
  );
  return (
    <>
      <PageHeader
        title={place.personName}
        before={`${place.courseName}, ${place.batchName}`}
        after={datesText(place.startsOn, place.lastDay)}
      />
      <PageBody>
        <div className="flex flex-wrap gap-x-24">
          <TextLink href={`/batches/${id}`}>Back to the batch</TextLink>
          <TextLink href={`/people/${place.personId}`}>
            See their record
          </TextLink>
        </div>
        {place.batchArchived ? (
          <p>This batch is archived. Restore it to change anything here.</p>
        ) : (
          <>
            {kind === "student" && !ended && !place.personRemoved && (
              <Section title="Move to another batch">
                {others.length > 0 ? (
                  <MoveForm
                    id={place.id}
                    batches={others.map((batch) => ({
                      id: batch.id,
                      name: `${batch.courseName}, ${batch.name}`,
                    }))}
                  />
                ) : (
                  <p className="text-ink-muted">There is no other batch.</p>
                )}
              </Section>
            )}
            <Section title="Dates">
              <PlaceDatesForm
                kind={kind}
                id={place.id}
                batchId={id}
                startsOn={place.startsOn}
                lastDay={place.lastDay ?? ""}
              />
            </Section>
            {!ended && (
              <Section title="End">
                <EndPlaceButton
                  kind={kind}
                  id={place.id}
                  name={place.personName}
                />
              </Section>
            )}
          </>
        )}
      </PageBody>
    </>
  );
}

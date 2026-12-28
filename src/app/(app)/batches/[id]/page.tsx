import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { readBatch, type Place } from "@/modules/batches";
import { count, datesText } from "../text";

export const metadata: Metadata = { title: "Batch" };

const Places = ({
  places,
  kind,
}: {
  places: Place[];
  kind: "teachers" | "students";
}) => (
  <RowList>
    {places.map((place) => (
      <PersonRow
        key={place.id}
        name={place.personName}
        href={`/batches/${place.batchId}/${kind}/${place.id}`}
        detail={datesText(place.startsOn, place.lastDay)}
        end={
          place.personRemoved ? (
            <Badge>Access removed</Badge>
          ) : (
            place.when === "later" && <Badge>Not started</Badge>
          )
        }
      />
    ))}
  </RowList>
);

export default async function BatchPage({
  params,
}: PageProps<"/batches/[id]">) {
  const access = await requireAccess();
  const batch = await readBatch(access, (await params).id).catch(hideRefusal);
  const past = [...batch.teachers, ...batch.students].some(
    (place) => place.when === "before",
  );
  const groups = [
    ["teachers", "Teachers", batch.teachers],
    ["students", "Students", batch.students],
  ] as const;
  return (
    <>
      <PageHeader
        title={batch.name}
        before={batch.courseName}
        after={
          batch.archived ? "Archived" : datesText(batch.startsOn, batch.endsOn)
        }
        action={
          <ButtonLink
            wide
            variant="secondary"
            href={`/batches/${batch.id}/edit`}
          >
            {batch.archived ? "Edit or restore" : "Edit batch"}
          </ButtonLink>
        }
      />
      <PageBody>
        {groups.map(([kind, title, places]) => {
          const open = places.filter((place) => place.when !== "before");
          const link = !batch.archived && (
            <TextLink href={`/batches/${batch.id}/${kind}/new`}>
              Add {kind}
            </TextLink>
          );
          return (
            <Section
              key={kind}
              title={
                open.length > 0
                  ? count(open.length, title.slice(0, -1).toLowerCase())
                  : title
              }
              end={link}
            >
              {open.length > 0 ? (
                <Places places={open} kind={kind} />
              ) : (
                <EmptyState title={`No ${kind} yet`}>
                  {kind === "teachers"
                    ? "Until you add a teacher, nobody but a Director sees this batch."
                    : "Add students who are already in People, or import a list there."}
                </EmptyState>
              )}
            </Section>
          );
        })}
        {past && (
          <Section title="Earlier">
            {groups.map(([kind, , places]) => {
              const ended = places.filter((place) => place.when === "before");
              return (
                ended.length > 0 && (
                  <Places key={kind} places={ended} kind={kind} />
                )
              );
            })}
          </Section>
        )}
      </PageBody>
    </>
  );
}

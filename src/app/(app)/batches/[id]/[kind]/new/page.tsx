import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { today } from "@/lib/today";
import { listPlacesNow, readBatch } from "@/modules/batches";
import { listPeople } from "@/modules/people";
import { AddPeopleForm } from "../../../forms";
import { kindFrom } from "../kind";

export const metadata: Metadata = { title: "Add to a batch" };

export default async function AddToBatchPage({
  params,
}: PageProps<"/batches/[id]/[kind]/new">) {
  const access = await requireAccess();
  const { id, kind: word } = await params;
  const kind = kindFrom(word);
  const batch = await readBatch(access, id).catch(hideRefusal);
  const inside = new Set(
    (kind === "teacher" ? batch.teachers : batch.students)
      .filter((place) => place.when !== "before")
      .map((place) => place.personId),
  );
  const places = await listPlacesNow(access, kind);
  const people = (await listPeople(access))
    .filter(
      (person) =>
        person.roles.includes(kind) &&
        person.status !== "removed" &&
        !inside.has(person.id),
    )
    .map((person) => {
      const others = places
        .filter((place) => place.personId === person.id)
        .map((place) => place.batchName);
      return {
        id: person.id,
        name: person.name,
        detail: others.length > 0 ? `In ${others.join(", ")}` : undefined,
      };
    })
    // Those without a batch are the likely ones.
    .sort((a, b) => Number(!!a.detail) - Number(!!b.detail));
  return (
    <>
      <PageHeader title={`Add ${word}`} after={batch.name} />
      <PageBody>
        {people.length === 0 ? (
          <EmptyState
            title={`No other ${word} to add`}
            action={<ButtonLink href="/people/new">Add person</ButtonLink>}
          >
            Everyone with the role {kind} is already in this batch, or nobody
            has the role yet.
          </EmptyState>
        ) : (
          <AddPeopleForm
            kind={kind}
            batchId={batch.id}
            people={people}
            today={today()}
          />
        )}
      </PageBody>
    </>
  );
}

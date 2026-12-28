import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { listPeople, type Person } from "@/modules/people";
import { rolesText, statusText } from "./text";

export const metadata: Metadata = { title: "People" };

const Rows = ({ people }: { people: Person[] }) => (
  <RowList>
    {people.map((person) => (
      <PersonRow
        key={person.id}
        name={person.name}
        href={`/people/${person.id}`}
        detail={rolesText(person.roles)}
        end={
          (person.status !== "active" || person.needs) && (
            <Badge>
              {person.status === "invited" && !person.needs
                ? "Invited"
                : statusText(person)}
            </Badge>
          )
        }
      />
    ))}
  </RowList>
);

export default async function PeoplePage() {
  const people = await listPeople(await requireAccess("people.read"));
  const removed = people.filter((person) => person.status === "removed");
  const current = people.filter((person) => person.status !== "removed");
  return (
    <>
      <PageHeader
        title="People"
        action={
          <div className="flex flex-wrap gap-12">
            <ButtonLink wide variant="secondary" href="/people/new">
              Add person
            </ButtonLink>
            <ButtonLink wide variant="secondary" href="/people/import">
              Import students
            </ButtonLink>
          </div>
        }
      />
      <PageBody>
        <Section title={`Current: ${current.length}`}>
          <Rows people={current} />
        </Section>
        {removed.length > 0 && (
          <Section title={`Access removed: ${removed.length}`}>
            <Rows people={removed} />
          </Section>
        )}
      </PageBody>
    </>
  );
}

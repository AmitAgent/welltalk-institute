import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { STATUS_TEXT } from "@/app/(app)/people/text";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { listPeople } from "@/modules/people";

export const metadata: Metadata = { title: "Overview" };

export default async function DirectorHome() {
  const access = await requireAccess("home.director");
  const people = (await listPeople(access)).filter(
    (person) => person.status !== "removed",
  );
  const active = people.filter((person) => person.status === "active").length;
  const waiting = people.filter((person) => person.status !== "active");
  return (
    <>
      <PageHeader
        title={`${active} of ${people.length} ${people.length === 1 ? "person" : "people"} can sign in`}
        action={
          <ButtonLink wide variant="secondary" href="/people/new">
            Add person
          </ButtonLink>
        }
      />
      <PageBody>
        <Section
          title="Cannot sign in yet"
          end={<TextLink href="/people">See everyone</TextLink>}
        >
          {waiting.length === 0 ? (
            <EmptyState title="Nobody is waiting">
              People you invite appear here until they choose a password.
            </EmptyState>
          ) : (
            <RowList>
              {waiting.map((person) => (
                <PersonRow
                  key={person.id}
                  name={person.name}
                  href={`/people/${person.id}`}
                  detail={STATUS_TEXT[person.status]}
                />
              ))}
            </RowList>
          )}
        </Section>
        <p className="text-ink-muted">
          Batches, activities and feedback are not built yet.
        </p>
      </PageBody>
    </>
  );
}

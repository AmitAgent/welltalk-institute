import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { listCoursesAndBatches, listPlacesNow } from "@/modules/batches";
import { listPeople } from "@/modules/people";
import { count, teachersText } from "../batches/text";
import { statusText } from "../people/text";

export const metadata: Metadata = { title: "Overview" };

/** The rest is one press away, so a long list does not hide what comes after it. */
const SHOWN = 5;

export default async function DirectorHome() {
  const access = await requireAccess("home.director");
  const people = (await listPeople(access)).filter(
    (person) => person.status !== "removed",
  );
  const { courses, batches } = await listCoursesAndBatches(access);
  const open = batches.filter((batch) => !batch.archived);
  const placed = new Set(
    (await listPlacesNow(access, "student")).map((place) => place.personId),
  );
  const students = people.filter((person) => person.roles.includes("student"));

  const withoutTeacher = open.filter((batch) => batch.teachers.length === 0);
  const withoutBatch = students.filter((person) => !placed.has(person.id));
  const cannotSignIn = people.filter(
    (person) => person.needs || person.status !== "active",
  );
  const nothing =
    withoutTeacher.length + withoutBatch.length + cannotSignIn.length === 0;
  return (
    <>
      <PageHeader
        title={
          open.length === 0
            ? "There are no batches yet"
            : `${count(students.length, "student")} and ${count(open.length, "open batch", "open batches")}`
        }
        action={
          open.length === 0 ? (
            <ButtonLink
              wide
              variant="secondary"
              href={
                courses.some((course) => !course.archived)
                  ? "/batches/new"
                  : "/batches/courses/new"
              }
            >
              {courses.some((course) => !course.archived)
                ? "Add batch"
                : "Add a course first"}
            </ButtonLink>
          ) : (
            <ButtonLink wide variant="secondary" href="/people/new">
              Add person
            </ButtonLink>
          )
        }
      />
      <PageBody>
        {nothing && (
          <EmptyState title="Nothing needs you">
            Every batch has a teacher, every student has a batch, and everyone
            can sign in.
          </EmptyState>
        )}
        {withoutTeacher.length > 0 && (
          <Section
            title={`${count(withoutTeacher.length, "batch", "batches")} without a teacher`}
          >
            <RowList>
              {withoutTeacher.map((batch) => (
                <PersonRow
                  key={batch.id}
                  name={batch.name}
                  detail={count(batch.students, "student")}
                  end={
                    <TextLink href={`/batches/${batch.id}/teachers/new`}>
                      Add
                      <span className="sr-only">
                        {" "}
                        a teacher to {batch.name}
                      </span>
                    </TextLink>
                  }
                />
              ))}
            </RowList>
          </Section>
        )}
        {cannotSignIn.length > 0 && (
          <Section
            title={`${count(cannotSignIn.length, "person", "people")} cannot sign in yet`}
            end={<TextLink href="/people">See everyone</TextLink>}
          >
            <RowList>
              {cannotSignIn.slice(0, SHOWN).map((person) => (
                <PersonRow
                  key={person.id}
                  name={person.name}
                  href={`/people/${person.id}`}
                  detail={statusText(person)}
                />
              ))}
            </RowList>
          </Section>
        )}
        {withoutBatch.length > 0 && (
          <Section
            title={`${count(withoutBatch.length, "student")} without a batch`}
          >
            <RowList>
              {withoutBatch.slice(0, SHOWN).map((person) => (
                <PersonRow
                  key={person.id}
                  name={person.name}
                  href={`/people/${person.id}`}
                />
              ))}
            </RowList>
            {withoutBatch.length > SHOWN && (
              <p className="text-ink-muted">
                And {withoutBatch.length - SHOWN} more. Open a batch and choose
                Add students to see them all first.
              </p>
            )}
          </Section>
        )}
        {open.length > 0 && (
          <Section
            title="Open batches"
            end={<TextLink href="/batches">See all batches</TextLink>}
          >
            <RowList>
              {open.map((batch) => (
                <PersonRow
                  key={batch.id}
                  name={batch.name}
                  href={`/batches/${batch.id}`}
                  detail={`${batch.courseName}. ${teachersText(batch.teachers)}`}
                  end={count(batch.students, "student")}
                />
              ))}
            </RowList>
          </Section>
        )}
        <p className="text-ink-muted">
          Activities and feedback are not built yet.
        </p>
      </PageBody>
    </>
  );
}

import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/states";
import { dayText } from "@/lib/dates";
import { listCoursesAndBatches, listPlacesNow } from "@/modules/batches";
import { PROGRESS_DAYS, readProgress } from "@/modules/evaluations/history";
import { COUNT_DAYS, readGrowthCounts } from "@/modules/growth";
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
  const progress = await readProgress(access);
  const learning = await readGrowthCounts(access);
  const total = { shared: 0, total: 0 };
  for (const batch of progress.batches.values()) {
    total.shared += batch.shared;
    total.total += batch.total;
  }
  const nothing =
    withoutTeacher.length +
      withoutBatch.length +
      cannotSignIn.length +
      progress.waiting.length ===
    0;
  return (
    <>
      <PageHeader
        title={
          open.length === 0
            ? "There are no batches yet"
            : total.total > 0
              ? `Feedback shared: ${total.shared} of ${total.total}`
              : `${count(students.length, "student")} and ${count(open.length, "open batch", "open batches")}`
        }
        after={
          total.total > 0
            ? `From the last ${PROGRESS_DAYS} days. One is expected for each student, or each group, who took part.`
            : undefined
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
        {total.total > 0 && (
          <Section title="Feedback shared by batch">
            <ul className="divide-y divide-line border-y border-line">
              {open.map((batch) => {
                const { shared, total } = progress.batches.get(batch.id) ?? {
                  shared: 0,
                  total: 0,
                };
                return (
                  <li key={batch.id} className="flex flex-col gap-8 py-12">
                    <strong className="[overflow-wrap:anywhere]">
                      {batch.name}
                    </strong>
                    {total === 0 ? (
                      <p className="text-ink-muted">No activity held</p>
                    ) : (
                      <Progress
                        done={shared}
                        total={total}
                        text={`${shared} of ${total} shared`}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </Section>
        )}
        {learning.quizStudents + learning.practiceStudents > 0 && (
          <Section title={`Quizzes and practice, last ${COUNT_DAYS} days`}>
            <ul className="divide-y divide-line border-y border-line">
              <li className="py-12">
                {count(learning.quizStudents, "student")} took a quiz
              </li>
              <li className="py-12">
                {count(learning.practiceStudents, "student")} practised,{" "}
                {count(learning.practices, "time")} in all
              </li>
            </ul>
            <p className="text-ink-muted">
              Only numbers. Answers and results stay with the students and their
              teachers.
            </p>
          </Section>
        )}
        {nothing && (
          <EmptyState title="Nothing needs you">
            Every batch has a teacher, every student has a batch, everyone can
            sign in, and no completed activity waits for feedback.
          </EmptyState>
        )}
        {progress.waiting.length > 0 && (
          <Section
            title={`${count(progress.waiting.length, "completed activity", "completed activities")} with feedback missing`}
          >
            <RowList>
              {progress.waiting.slice(0, SHOWN).map((activity) => (
                <PersonRow
                  key={activity.id}
                  name={activity.title}
                  detail={`${activity.batchName}, ${dayText(activity.heldOn)}`}
                  end={`${activity.waiting} waiting`}
                />
              ))}
            </RowList>
            {progress.waiting.length > SHOWN && (
              <p className="text-ink-muted">
                And {progress.waiting.length - SHOWN} more.
              </p>
            )}
          </Section>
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
        {progress.held.length > 0 && (
          <Section title="Activities held in the last 7 days">
            <RowList>
              {progress.held.slice(0, SHOWN).map((activity) => (
                <PersonRow
                  key={activity.id}
                  name={activity.title}
                  detail={activity.batchName}
                  end={dayText(activity.heldOn)}
                />
              ))}
            </RowList>
            {progress.held.length > SHOWN && (
              <p className="text-ink-muted">
                And {progress.held.length - SHOWN} more.
              </p>
            )}
          </Section>
        )}
      </PageBody>
    </>
  );
}

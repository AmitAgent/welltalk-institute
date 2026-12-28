import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { momentText } from "@/lib/today";
import { listActivity } from "@/modules/audit/activity";
import { listCoursesAndBatches } from "@/modules/batches";
import { OVERVIEW_DAYS, readOverview } from "@/modules/overview";
import { ACTION_TEXT, asSentence, IMPORTANT_ACTIONS } from "../activity/text";
import { NewAnnouncements } from "../announcements/list";
import { count, teachersText } from "../batches/text";
import { batchNumbers, NEEDS, type Need } from "./text";

export const metadata: Metadata = { title: "Overview" };

const CHANGES = 5;

/** Three questions, in this order: what needs me, what is happening, what changed. */
export default async function DirectorHome() {
  const access = await requireAccess("home.director");
  const [overview, { entries }] = await Promise.all([
    readOverview(access),
    listActivity(access, undefined, {
      actions: IMPORTANT_ACTIONS,
      limit: CHANGES,
    }),
  ]);
  const { batches } = overview;
  const needs = (Object.keys(NEEDS) as Need[])
    .map((need) => ({ need, size: NEEDS[need].size(overview) }))
    .filter(({ size }) => size > 0);
  const noCourse =
    batches.length === 0 &&
    !(await listCoursesAndBatches(access)).courses.some(
      (course) => !course.archived,
    );
  return (
    <>
      <PageHeader
        title={
          batches.length === 0
            ? "There are no batches yet"
            : needs.length > 0
              ? `${count(needs.length, "thing")} to look at`
              : "Nothing needs you now"
        }
        action={
          batches.length === 0 ? (
            <ButtonLink
              wide
              variant="secondary"
              href={noCourse ? "/batches/courses/new" : "/batches/new"}
            >
              {noCourse ? "Add a course first" : "Add batch"}
            </ButtonLink>
          ) : (
            <ButtonLink wide variant="secondary" href="/people/new">
              Add person
            </ButtonLink>
          )
        }
        actionAfterMain={batches.length > 0}
      />
      <PageBody>
        <Section title="What needs you">
          {needs.length === 0 ? (
            <EmptyState title="Nothing now">
              Every batch has a teacher, every student has a batch, everyone can
              sign in, and no note waits long for feedback.
            </EmptyState>
          ) : (
            <RowList>
              {needs.map(({ need, size }) => (
                <PersonRow
                  key={need}
                  name={NEEDS[need].title(size)}
                  href={`/director/needs/${need}`}
                  detail={NEEDS[need].why}
                />
              ))}
            </RowList>
          )}
        </Section>
        {batches.length > 0 && (
          <div className="tablet:hidden">
            <ButtonLink wide variant="secondary" href="/people/new">
              Add person
            </ButtonLink>
          </div>
        )}
        <NewAnnouncements access={access} />
        {batches.length > 0 && (
          <Section
            title={`What is happening, last ${OVERVIEW_DAYS} days`}
            end={<TextLink href="/batches">See all batches</TextLink>}
          >
            <ul className="divide-y divide-line border-y border-line">
              {batches.map((batch) => {
                const n = batchNumbers(batch);
                const page = `/director/batches/${batch.id}` as const;
                return (
                  <li key={batch.id} className="flex flex-col gap-12 py-16">
                    <div className="[overflow-wrap:anywhere]">
                      <h3 className="text-18">
                        <TextLink href={page}>{batch.name}</TextLink>
                      </h3>
                      <p className="text-ink-muted">
                        {batch.courseName}. {teachersText(batch.teachers)}.{" "}
                        {count(batch.students, "student")}.
                      </p>
                    </div>
                    <dl className="grid grid-cols-2 gap-x-16 gap-y-12 desktop:grid-cols-4">
                      {[
                        ["Activities held", `${n.held}`],
                        [
                          "Feedback shared",
                          n.expected === 0
                            ? "None expected"
                            : `${n.shared} of ${n.expected}`,
                        ],
                        [
                          "Quizzes",
                          n.quizzes === 0
                            ? "None"
                            : `${n.quizzes}, taken ${count(n.quizzesDone, "time")}`,
                        ],
                        [
                          "Practice given",
                          n.practice === 0
                            ? "None"
                            : `${n.practice}, done ${count(n.practiceDone, "time")}`,
                        ],
                      ].map(([label, value]) => (
                        <div key={label}>
                          <dt className="text-ink-muted">{label}</dt>
                          <dd className="font-semibold">{value}</dd>
                        </div>
                      ))}
                    </dl>
                  </li>
                );
              })}
            </ul>
            <p className="text-ink-muted">
              Only numbers. Notes, feedback, answers and results stay with the
              students and their teachers. Open a batch to see what was counted.
            </p>
          </Section>
        )}
        {entries.length > 0 && (
          <Section
            title="What changed"
            end={<TextLink href="/activity">See the activity log</TextLink>}
          >
            <RowList>
              {entries.map((entry) => (
                <PersonRow
                  key={entry.id}
                  name={ACTION_TEXT[entry.action]!}
                  detail={`${asSentence(entry.about)} ${entry.actor ? `By ${entry.actor}` : "On the server"}, ${momentText(entry.at)}.`}
                />
              ))}
            </RowList>
          </Section>
        )}
      </PageBody>
    </>
  );
}

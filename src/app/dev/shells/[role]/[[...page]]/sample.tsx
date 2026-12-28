import type { Route } from "next";
import type { ReactNode } from "react";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import type { MenuItem } from "@/components/shell/menu";
import { Badge } from "@/components/ui/badge";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { FeedbackPanel, OriginalNote } from "@/components/ui/feedback-panel";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { Progress, Ticks } from "@/components/ui/progress";

/** All previews share one dynamic page, which the route check for real menus cannot see. */
const preview = (path: `/dev/shells/${string}`) => path as Route;

/** Invented content that follows docs/design. Real menus are added with their real pages. */
export const SAMPLE_MENUS = {
  director: [
    { href: preview("/dev/shells/director"), label: "Overview" },
    {
      href: preview("/dev/shells/director/batches"),
      label: "Courses and batches",
      short: "Batches",
    },
    { href: preview("/dev/shells/director/students"), label: "Students" },
    { href: preview("/dev/shells/director/teachers"), label: "Teachers" },
    { href: preview("/dev/shells/director/log"), label: "Activity log" },
    { href: preview("/dev/shells/director/settings"), label: "Settings" },
  ],
  teacher: [
    { href: preview("/dev/shells/teacher"), label: "Today" },
    { href: preview("/dev/shells/teacher/activities"), label: "Activities" },
    {
      href: preview("/dev/shells/teacher/batches"),
      label: "My batches",
      short: "Batches",
    },
    {
      href: preview("/dev/shells/teacher/history"),
      label: "Feedback history",
      short: "History",
    },
  ],
  student: [
    { href: preview("/dev/shells/student"), label: "Home" },
    { href: preview("/dev/shells/student/activities"), label: "Activities" },
    { href: preview("/dev/shells/student/me"), label: "Me" },
  ],
} satisfies Record<string, MenuItem[]>;

/** The side menu says "Sample data" on larger screens. */
const SampleMark = () => (
  <div className="tablet:hidden">
    <Badge tone="draft">Sample data</Badge>
  </div>
);
const TwoColumns = ({ children }: { children: ReactNode }) => (
  <div className="grid gap-40 desktop:grid-cols-2">{children}</div>
);

const SAMPLE_BATCHES = [
  { batch: "A", teacher: 1, done: 8, total: 14 },
  { batch: "B", teacher: 1, done: 12, total: 13 },
  { batch: "C", teacher: 2, done: 10, total: 12 },
];
const sum = (key: "done" | "total") =>
  SAMPLE_BATCHES.reduce((all, batch) => all + batch[key], 0);

function DirectorHome() {
  return (
    <>
      <PageHeader
        context="Sample data"
        before="This week, 22 to 28 December"
        title={`${sum("done")} of ${sum("total")} students have feedback`}
        action={
          <ButtonLink
            wide
            variant="secondary"
            href={preview("/dev/shells/director/students")}
          >
            Add student
          </ButtonLink>
        }
      />
      <PageBody>
        <Section
          title="Students with feedback shared, by batch"
          end={
            <p className="flex gap-16 text-14 text-ink-muted">
              <span className="flex items-center gap-8">
                <span aria-hidden="true" className="size-12 bg-indigo" />
                Shared
              </span>
              <span className="flex items-center gap-8">
                <span aria-hidden="true" className="size-12 bg-indigo-soft" />
                Waiting for teacher
              </span>
            </p>
          }
        >
          <ul className="flex flex-col gap-24 desktop:gap-16">
            {SAMPLE_BATCHES.map(({ batch, teacher, done, total }) => (
              <li
                key={batch}
                className="grid gap-x-24 gap-y-8 desktop:grid-cols-[13.5rem_1fr] desktop:items-center"
              >
                <div>
                  <TextLink href={preview("/dev/shells/director/batches")}>
                    Sample batch {batch}
                  </TextLink>
                  <p className="text-14 text-ink-muted">Teacher {teacher}</p>
                </div>
                <Progress
                  done={done}
                  total={total}
                  text={`${done} of ${total} shared`}
                />
              </li>
            ))}
          </ul>
        </Section>
        <TwoColumns>
          <Section title="Needs you">
            <RowList>
              <PersonRow
                name="Sample batch D has no teacher"
                detail="9 students, starts Thursday"
                end={
                  <TextLink href={preview("/dev/shells/director/batches")}>
                    Assign
                  </TextLink>
                }
              />
              <PersonRow
                name="3 students have not signed in"
                detail="They cannot see their feedback yet"
                end={
                  <TextLink href={preview("/dev/shells/director/students")}>
                    Send link again
                  </TextLink>
                }
              />
            </RowList>
          </Section>
          <Section title="Activities held this week">
            <RowList>
              {[
                ["Debate: phones in class", "Batch A"],
                ["Podcast in pairs", "Batch B"],
                ["Speaking in a public place", "Batch C"],
              ].map(([name, batch]) => (
                <li key={name} className="flex justify-between gap-16 py-12">
                  <span>{name}</span>
                  <span className="flex-none text-ink-muted">{batch}</span>
                </li>
              ))}
            </RowList>
          </Section>
        </TwoColumns>
      </PageBody>
    </>
  );
}

function TeacherHome() {
  const newActivity = (
    <ButtonLink
      wide
      variant="secondary"
      href={preview("/dev/shells/teacher/activities")}
    >
      New activity
    </ButtonLink>
  );
  return (
    <>
      <PageHeader
        context="Sample data"
        before="Monday, 28 December"
        title="6 students still need feedback"
        action={newActivity}
        actionAfterMain
      />
      <PageBody>
        <section
          aria-label="Continue"
          className="flex flex-col gap-24 rounded-panel border border-line bg-surface p-16 tablet:p-24 desktop:flex-row desktop:items-center desktop:gap-40"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-8">
            <p className="text-ink-muted">Sample batch A, group activity</p>
            <h2 className="text-28">
              Debate: Should phones be allowed in class?
            </h2>
            <Ticks
              done={8}
              total={14}
              text="8 of 14 students have a note. Next is Student 9."
            />
          </div>
          <ButtonLink
            wide
            size="large"
            href={preview("/dev/shells/teacher/activities")}
          >
            Continue notes
          </ButtonLink>
        </section>
        <div className="tablet:hidden">{newActivity}</div>
        <TwoColumns>
          <Section
            title="Drafts to approve"
            end={
              <TextLink href={preview("/dev/shells/teacher/history")}>
                See all 3
              </TextLink>
            }
          >
            {[
              ["Student 3", "content good, grammar mistakes, confidence good"],
              ["Student 7", "strong opening, rushed the end"],
            ].map(([student, note]) => (
              <div
                key={student}
                className="flex flex-col items-start gap-12 rounded-panel drawn-line border-dashed border-ink-muted bg-surface p-16"
              >
                <p className="flex w-full flex-wrap justify-between gap-x-12">
                  <strong>{student}</strong>
                  <span className="text-14 text-ink-muted">
                    AI draft, not sent
                  </span>
                </p>
                <p>
                  Your note: <OriginalNote>{note!}</OriginalNote>
                </p>
                <ButtonLink href={preview("/dev/shells/teacher/history")}>
                  Review
                </ButtonLink>
              </div>
            ))}
          </Section>
          <Section title="Next in class">
            <RowList>
              {[
                ["Today", "Impromptu speaking", "Sample batch B, individual"],
                [
                  "Tuesday",
                  "Role-play: at the bank",
                  "Sample batch A, 4 groups",
                ],
                ["Thursday", "Storytelling", "Sample batch B, individual"],
              ].map(([day, title, detail]) => (
                <li key={day} className="flex gap-16 py-16">
                  <span className="w-[5rem] flex-none text-ink-muted">
                    {day}
                  </span>
                  <span>
                    <strong>{title}</strong>
                    <br />
                    {detail}
                  </span>
                </li>
              ))}
            </RowList>
          </Section>
        </TwoColumns>
      </PageBody>
    </>
  );
}

function StudentHome() {
  return (
    <>
      <PageHeader
        context="Sample batch A"
        before="Your next step"
        title="Say your main argument again in three short sentences"
        after="From Teacher 1, after Monday's debate"
      />
      <PageBody>
        <Section title="New feedback" end={<SampleMark />}>
          <FeedbackPanel
            source={{
              kind: "teacher",
              approvedBy: "Teacher 1",
              aiHelped: true,
            }}
            title="Debate: phones in class"
            date="28 Dec"
            didWell="Your content was good, and you spoke with confidence."
            workOn="There were some grammar mistakes. Your expression can also improve."
          />
        </Section>
        <Section title="Earlier">
          <RowList>
            {[
              ["Storytelling", "19 Dec"],
              ["Impromptu speaking", "12 Dec"],
            ].map(([name, date]) => (
              <li key={name} className="flex justify-between gap-12 py-12">
                <span>{name}</span>
                <span className="text-ink-muted">{date}</span>
              </li>
            ))}
          </RowList>
        </Section>
      </PageBody>
    </>
  );
}

export const SAMPLE_HOMES = {
  director: DirectorHome,
  teacher: TeacherHome,
  student: StudentHome,
};

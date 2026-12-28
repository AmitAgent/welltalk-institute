import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { readBank, type Question } from "@/modules/quizzes/questions";
import { count } from "../../batches/text";
import { DIFFICULTY_TEXT, KIND_TEXT } from "../text";

export const metadata: Metadata = { title: "Question bank" };

const Rows = ({ questions }: { questions: Question[] }) => (
  <RowList>
    {questions.map((question) => (
      <PersonRow
        key={question.id}
        name={question.prompt}
        href={`/quizzes/questions/${question.id}`}
        detail={`${KIND_TEXT[question.kind]}. ${question.uses === 0 ? "Not used yet" : `Used in ${count(question.uses, "quiz", "quizzes")}`}.`}
        end={<Badge>{DIFFICULTY_TEXT[question.difficulty]}</Badge>}
      />
    ))}
  </RowList>
);

export default async function QuestionBankPage({
  searchParams,
}: PageProps<"/quizzes/questions">) {
  const access = await requireAccess("quizzes.manage");
  const { course: asked } = await searchParams;
  const { courses, course, questions } = await readBank(
    access,
    typeof asked === "string" ? asked : undefined,
  ).catch(hideRefusal);
  const open = questions.filter((question) => !question.archived);
  const archived = questions.filter((question) => question.archived);
  const topics = [...new Set(open.map((question) => question.topic))];
  return (
    <>
      <PageHeader
        title={
          open.length === 0
            ? "No questions yet"
            : `${count(open.length, "question")} about ${count(topics.length, "topic")}`
        }
        before={course ? `Question bank, ${course.name}` : "Question bank"}
        action={
          course && (
            <ButtonLink
              wide
              variant="secondary"
              href={`/quizzes/questions/new?course=${course.id}`}
            >
              New question
            </ButtonLink>
          )
        }
      />
      <PageBody>
        {!course && (
          <EmptyState title="You have no batches">
            The question bank belongs to a course you teach.
          </EmptyState>
        )}
        {course && open.length === 0 && (
          <EmptyState title="Write the first question">
            Give it a topic. Results show which topics to explain again.
          </EmptyState>
        )}
        {topics.map((topic) => (
          <Section key={topic} title={topic}>
            <Rows
              questions={open.filter((question) => question.topic === topic)}
            />
          </Section>
        ))}
        {archived.length > 0 && (
          <Section title="Archived">
            <Rows questions={archived} />
          </Section>
        )}
        {courses.length > 1 && (
          <Section title="Other courses">
            <RowList>
              {courses
                .filter((one) => one.id !== course?.id)
                .map((one) => (
                  <PersonRow
                    key={one.id}
                    name={one.name}
                    href={`/quizzes/questions?course=${one.id}`}
                  />
                ))}
            </RowList>
          </Section>
        )}
      </PageBody>
    </>
  );
}

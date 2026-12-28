import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { momentText } from "@/lib/today";
import { listTaughtBatches } from "@/modules/batches";
import { listQuizzes, type QuizSummary } from "@/modules/quizzes";
import { count } from "../batches/text";
import { STATE_TEXT } from "./text";

export const metadata: Metadata = { title: "Quizzes" };

export default async function QuizzesPage() {
  const access = await requireAccess("quizzes.manage");
  const batches = await listTaughtBatches(access);
  const quizzes = (await listQuizzes(access)).filter((one) => !one.archived);
  const open = quizzes.filter((quiz) => quiz.state === "open").length;
  const rows = (list: QuizSummary[]) => (
    <RowList>
      {list.map((quiz) => (
        <PersonRow
          key={quiz.id}
          name={quiz.title}
          href={`/quizzes/${quiz.id}`}
          detail={`${quiz.batchName}. ${count(quiz.minutes, "minute")}, opens ${momentText(quiz.opensAt)}.`}
          end={
            <Badge tone={quiz.state === "draft" ? "draft" : "neutral"}>
              {STATE_TEXT[quiz.state]}
            </Badge>
          }
        />
      ))}
    </RowList>
  );
  const closed = quizzes.filter((quiz) => quiz.state === "closed");
  const current = quizzes.filter((quiz) => quiz.state !== "closed");
  return (
    <>
      <PageHeader
        title={
          open > 0
            ? `${count(open, "quiz", "quizzes")} open now`
            : quizzes.length === 0
              ? "No quizzes yet"
              : "No quiz is open"
        }
        before="Quizzes"
        action={
          batches.length > 0 && (
            <ButtonLink wide variant="secondary" href="/quizzes/new">
              New quiz
            </ButtonLink>
          )
        }
      />
      <PageBody>
        {batches.length === 0 && (
          <EmptyState title="You have no batches">
            A quiz belongs to a batch. You can make one when the Director adds
            you to a batch.
          </EmptyState>
        )}
        {current.length > 0 && (
          <Section title="Now and next">{rows(current)}</Section>
        )}
        {closed.length > 0 && <Section title="Closed">{rows(closed)}</Section>}
        {batches.length > 0 && (
          <Section title="Also here">
            <RowList>
              <PersonRow
                name="Question bank"
                href="/quizzes/questions"
                detail="The questions that quizzes are made from, shared with the teachers of your course."
              />
              <PersonRow
                name="Questions asked in class"
                href="/quizzes/asked"
                detail="A short record of whom you asked what. Separate from quizzes."
              />
            </RowList>
          </Section>
        )}
      </PageBody>
    </>
  );
}

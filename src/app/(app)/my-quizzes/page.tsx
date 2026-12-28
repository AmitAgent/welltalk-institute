import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { momentText } from "@/lib/today";
import { listOwnQuizzes, type OwnQuiz } from "@/modules/quizzes/student";
import { count } from "../batches/text";
import { whenText } from "./text";

export const metadata: Metadata = { title: "Quizzes" };

const Rows = ({ quizzes }: { quizzes: OwnQuiz[] }) => (
  <RowList>
    {quizzes.map((quiz) => (
      <PersonRow
        key={quiz.id}
        name={quiz.title}
        href={`/my-quizzes/${quiz.id}`}
        detail={`${quiz.batchName}. ${count(quiz.minutes, "minute")}. ${whenText(quiz, momentText)}`}
        end={quiz.state === "writing" && <Badge>Writing</Badge>}
      />
    ))}
  </RowList>
);

export default async function MyQuizzesPage() {
  const access = await requireAccess("quizzes.take");
  const quizzes = await listOwnQuizzes(access);
  const where = (...states: OwnQuiz["state"][]) =>
    quizzes.filter((quiz) => states.includes(quiz.state));
  const now = where("writing", "can_start");
  const next = where("upcoming", "done");
  const past = where("results", "missed");
  return (
    <>
      <PageHeader
        title={
          now.length > 0
            ? `${count(now.length, "quiz", "quizzes")} to do now`
            : "No quiz to do now"
        }
        before="Quizzes"
      />
      <PageBody>
        {quizzes.length === 0 && (
          <EmptyState title="No quizzes yet">
            They appear here when your teacher makes one for your batch.
          </EmptyState>
        )}
        {now.length > 0 && (
          <Section title="Now">
            <Rows quizzes={now} />
          </Section>
        )}
        {next.length > 0 && (
          <Section title="Waiting">
            <Rows quizzes={next} />
          </Section>
        )}
        {past.length > 0 && (
          <Section title="Closed">
            <Rows quizzes={past} />
          </Section>
        )}
      </PageBody>
    </>
  );
}

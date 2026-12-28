import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { TextLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { localTime } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import { momentText } from "@/lib/today";
import { readQuiz, type FullQuiz } from "@/modules/quizzes";
import { count } from "../../batches/text";
import {
  ArchiveQuiz,
  CloseQuiz,
  PickAgain,
  PublishQuiz,
  TimesForm,
} from "../forms";
import { countsText, DIFFICULTY_TEXT, KIND_TEXT, STATE_TEXT } from "../text";

export const metadata: Metadata = { title: "Quiz" };

function studentText(student: FullQuiz["students"][number]) {
  const last = student.attempts.at(-1);
  if (!last) return "Has not started";
  if (!last.startedAt) return "May try again, has not started";
  if (!last.finished) return `Set ${last.set}. Writing now`;
  return `Set ${last.set}. ${countsText(last.counts)}`;
}

export default async function QuizPage({ params }: PageProps<"/quizzes/[id]">) {
  const access = await requireAccess();
  const quiz = await readQuiz(access, (await params).id).catch(hideRefusal);
  const { id, state } = quiz;
  const again = quiz.topics.filter((topic) => topic.explainAgain);
  const finished = quiz.students.filter((student) =>
    student.attempts.some((attempt) => attempt.finished),
  ).length;
  const zone = getEnv().TIME_ZONE;
  return (
    <>
      <PageHeader
        title={quiz.title}
        before={`${quiz.batchName}. ${STATE_TEXT[state]}`}
        after={`${count(quiz.minutes, "minute")}. Opens ${momentText(quiz.opensAt)}, closes ${momentText(quiz.closesAt)}`}
      />
      <PageBody>
        {state === "draft" && (
          <Section title="Check the questions, then publish">
            <p>Students cannot see this quiz yet.</p>
            <div className="flex flex-col gap-12 tablet:flex-row tablet:items-start">
              <div>
                <PublishQuiz id={id} batch={quiz.batchName} />
              </div>
              <div>
                <PickAgain id={id} />
              </div>
            </div>
          </Section>
        )}
        {finished > 0 && (
          <Section title="Topics to explain again">
            {again.length === 0 ? (
              <p>
                None so far. At least 7 of 10 answers were right in every topic
                that is marked.
              </p>
            ) : (
              <RowList>
                {again.map((topic) => (
                  <PersonRow
                    key={topic.topic}
                    name={topic.topic}
                    detail={`${topic.right} of ${topic.asked} answers right`}
                    end={
                      <TextLink
                        href={`/practice/new?course=${quiz.courseId}&topic=${encodeURIComponent(topic.topic)}`}
                      >
                        Make practice
                        <span className="sr-only"> about {topic.topic}</span>
                      </TextLink>
                    }
                  />
                ))}
              </RowList>
            )}
            {quiz.waiting > 0 && (
              <p>
                {count(quiz.waiting, "written answer")} not marked yet. Open a
                student below to mark. They are not counted here.
              </p>
            )}
            <p className="text-ink-muted">
              A topic is listed when fewer than 7 of 10 answers were right. It
              counts the last try of each student.
            </p>
          </Section>
        )}
        {finished > 0 && quiz.topics.length > again.length && (
          <Section title="Other topics">
            <RowList>
              {quiz.topics
                .filter((topic) => !topic.explainAgain)
                .map((topic) => (
                  <PersonRow
                    key={topic.topic}
                    name={topic.topic}
                    detail={
                      topic.asked > 0
                        ? `${topic.right} of ${topic.asked} answers right`
                        : "Not marked yet"
                    }
                  />
                ))}
            </RowList>
          </Section>
        )}
        {state !== "draft" && (
          <Section title={`${finished} of ${quiz.students.length} finished`}>
            {quiz.students.length === 0 && (
              <EmptyState title="No students in this batch">
                The Director adds them.
              </EmptyState>
            )}
            <RowList>
              {quiz.students.map((student) => (
                <PersonRow
                  key={student.id}
                  name={student.name}
                  href={
                    student.attempts.length > 0
                      ? `/quizzes/${id}/students/${student.id}`
                      : undefined
                  }
                  detail={studentText(student)}
                  end={
                    student.attempts.some(
                      (one) => one.finished && one.counts.waiting > 0,
                    ) && <Badge>To mark</Badge>
                  }
                />
              ))}
            </RowList>
          </Section>
        )}
        {quiz.sets.map((set) => (
          <Section
            key={set.label}
            title={
              quiz.sets.length === 1 ? "The questions" : `Set ${set.label}`
            }
          >
            <ol className="flex max-w-[40rem] list-decimal flex-col gap-16 pl-24 [overflow-wrap:anywhere]">
              {set.questions.map((question) => (
                <li key={question.id}>
                  <p className="whitespace-pre-wrap">{question.prompt}</p>
                  {question.choices && (
                    <ul className="list-disc pl-24">
                      {question.choices.map((choice, i) => (
                        <li key={i}>
                          {i === question.key.correct ? (
                            <strong>{choice} (right)</strong>
                          ) : (
                            choice
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  {question.key.example && (
                    <p>Example: {question.key.example}</p>
                  )}
                  <p className="text-ink-muted">
                    {question.topic}. {DIFFICULTY_TEXT[question.difficulty]}.{" "}
                    {KIND_TEXT[question.kind]}.
                  </p>
                </li>
              ))}
            </ol>
          </Section>
        ))}
        {state !== "closed" && (
          <Section title="Times">
            <TimesForm
              key={`${+quiz.opensAt}${+quiz.closesAt}`}
              id={id}
              opensAt={localTime(quiz.opensAt, zone)}
              closesAt={localTime(quiz.closesAt, zone)}
              isOpen={state === "open"}
            />
            {state === "open" && <CloseQuiz id={id} />}
          </Section>
        )}
        {state !== "open" && (
          <Section title="Put away">
            <ArchiveQuiz id={id} />
          </Section>
        )}
      </PageBody>
    </>
  );
}

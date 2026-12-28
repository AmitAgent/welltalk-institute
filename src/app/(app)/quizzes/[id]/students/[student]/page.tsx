import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { TextLink } from "@/components/ui/button";
import { momentText } from "@/lib/today";
import { readQuiz } from "@/modules/quizzes";
import { isChoice } from "@/modules/quizzes/results";
import type { Result } from "@/modules/quizzes/results";
import { AllowAttempt, MarkForm } from "../../../forms";
import { answerText, countsText, OUTCOME_TEXT } from "../../../text";

export const metadata: Metadata = { title: "Quiz of a student" };

export default async function StudentQuizPage({
  params,
}: PageProps<"/quizzes/[id]/students/[student]">) {
  const access = await requireAccess();
  const { id, student: studentId } = await params;
  const quiz = await readQuiz(access, id).catch(hideRefusal);
  const student = quiz.students.find((one) => one.id === studentId);
  if (!student || student.attempts.length === 0) notFound();
  const last = student.attempts.at(-1)!;
  return (
    <>
      <PageHeader
        title={student.name}
        before={`${quiz.title}, ${quiz.batchName}`}
        after={last.finished ? countsText(last.counts) : "Not finished"}
      />
      <PageBody>
        <p>
          <TextLink href={`/quizzes/${quiz.id}`}>Back to the quiz</TextLink>
        </p>
        {student.attempts.toReversed().map((attempt) => (
          <Section
            key={attempt.id}
            title={
              student.attempts.length === 1
                ? `Set ${attempt.set}`
                : `Try ${attempt.number}, set ${attempt.set}`
            }
          >
            <p className="text-ink-muted">
              {attempt.startedAt
                ? `Started ${momentText(attempt.startedAt)}. ${attempt.submittedAt ? `Handed in ${momentText(attempt.submittedAt)}.` : attempt.finished ? "The time ran out." : "Writing now."}`
                : "Not started."}
              {attempt.reason && ` Another try because: ${attempt.reason}`}
            </p>
            {attempt.finished && (
              <ol className="flex flex-col gap-24">
                {attempt.answers.map(
                  ({ question, key, answer, outcome, mark }, i) => (
                    <li
                      key={question.id}
                      className="flex flex-col gap-8 border-t border-line pt-16 [overflow-wrap:anywhere]"
                    >
                      <p className="font-semibold whitespace-pre-wrap">
                        {i + 1}. {question.prompt}
                      </p>
                      <p className="whitespace-pre-wrap">
                        {answerText(question, answer) ?? "No answer"}
                      </p>
                      <p>
                        <strong>{OUTCOME_TEXT[outcome]}</strong>
                        {mark && `, marked by ${mark.by}`}
                        {outcome === "wrong" &&
                          key.correct !== null &&
                          `. Right: ${question.choices![key.correct]}`}
                      </p>
                      {mark?.comment && <p>To the student: {mark.comment}</p>}
                      {!isChoice(question.kind) && key.example && (
                        <p className="text-ink-muted">Example: {key.example}</p>
                      )}
                      {!isChoice(question.kind) && outcome !== "none" && (
                        <MarkForm
                          key={mark?.version ?? 0}
                          quizId={quiz.id}
                          attemptId={attempt.id}
                          questionId={question.id}
                          mark={
                            mark && {
                              version: mark.version,
                              result: outcome as Result,
                              comment: mark.comment,
                            }
                          }
                        />
                      )}
                    </li>
                  ),
                )}
              </ol>
            )}
          </Section>
        ))}
        {quiz.state === "open" && last.finished && (
          <Section title="Another try">
            <p>
              Only while the quiz is open, because students see the answers
              afterwards. This try stays in the record.
            </p>
            <AllowAttempt id={quiz.id} studentId={student.id} />
          </Section>
        )}
      </PageBody>
    </>
  );
}

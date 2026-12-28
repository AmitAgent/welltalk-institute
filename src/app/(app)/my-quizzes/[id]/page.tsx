import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ActionButton } from "@/components/ui/confirm-button";
import { momentText } from "@/lib/today";
import { readOwnQuiz, type OwnQuizPage } from "@/modules/quizzes/student";
import { count } from "../../batches/text";
import { countsText, OUTCOME_TEXT } from "../../quizzes/text";
import { startQuizAction } from "../actions";
import { whenText } from "../text";
import { TakeQuiz } from "./take";

export const metadata: Metadata = { title: "Quiz" };

function Results({
  results,
}: {
  results: NonNullable<OwnQuizPage["results"]>;
}) {
  return (
    <Section title="Your answers">
      <ol className="flex max-w-[40rem] flex-col gap-24">
        {results.answers.map((one, i) => (
          <li
            key={one.id}
            className="flex flex-col gap-8 border-t border-line pt-16 [overflow-wrap:anywhere]"
          >
            <p className="font-semibold whitespace-pre-wrap">
              {i + 1}. {one.prompt}
            </p>
            <p className="whitespace-pre-wrap">
              You: {one.answer?.trim() || "no answer"}
            </p>
            {one.key || one.outcome !== "waiting" ? (
              <p>
                <strong>
                  {one.outcome === "waiting"
                    ? "Your teacher has not marked it yet"
                    : OUTCOME_TEXT[one.outcome]}
                </strong>
                {one.markedBy && `, marked by ${one.markedBy}`}
              </p>
            ) : (
              <p>
                The answer is shown when another class has finished the same
                question.
              </p>
            )}
            {one.comment && <p>{one.comment}</p>}
            {one.key && one.outcome !== "right" && one.key.right && (
              <p>
                {one.choices ? "Right answer: " : "A good answer: "}
                {one.key.right}
              </p>
            )}
            {one.key?.explanation && (
              <p className="text-ink-muted">{one.key.explanation}</p>
            )}
          </li>
        ))}
      </ol>
      {results.tries > 1 && (
        <p className="text-ink-muted">
          You had {results.tries} tries. This is the last one.
        </p>
      )}
    </Section>
  );
}

export default async function MyQuizPage({
  params,
}: PageProps<"/my-quizzes/[id]">) {
  const access = await requireAccess();
  const quiz = await readOwnQuiz(access, (await params).id).catch(hideRefusal);
  if (quiz.writing)
    return (
      <TakeQuiz
        key={quiz.writing.attemptId}
        owner={access.membershipId}
        title={quiz.title}
        {...quiz.writing}
      />
    );
  return (
    <>
      <PageHeader
        title={quiz.title}
        before={quiz.batchName}
        after={
          quiz.results
            ? countsText(quiz.results.counts)
            : whenText(quiz, momentText)
        }
      />
      <PageBody>
        {quiz.state === "can_start" && (
          <Section title="Before you start">
            <ul className="flex max-w-[40rem] list-disc flex-col gap-4 pl-24">
              <li>
                You have {count(quiz.minutes, "minute")}. The clock starts when
                you press Start and does not stop.
              </li>
              <li>Every answer is saved as you go.</li>
              <li>
                If the connection is lost, open this page again. Your answers
                are still there.
              </li>
              <li>You have one try.</li>
            </ul>
            <ActionButton
              text="Start"
              busy="Starting"
              variant="primary"
              action={startQuizAction.bind(null, quiz.id)}
            />
          </Section>
        )}
        {quiz.state === "done" && (
          <p>
            You are finished. The answers are shown when the quiz has closed for
            everyone.
          </p>
        )}
        {quiz.results && <Results results={quiz.results} />}
      </PageBody>
    </>
  );
}

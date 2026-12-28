import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { momentText } from "@/lib/today";
import { practiceAiText, readPracticeAi } from "@/modules/practice-ai";
import { readOwnTry } from "@/modules/practice/student";
import { AiPracticeFeedback } from "../../../practice/ai-feedback";
import { PracticeAnswers } from "../../../practice/answers";
import { practiceCountText } from "../../../practice/text";
import { AskAi } from "./ask-ai";

export const metadata: Metadata = { title: "What you practised" };

export default async function OwnTryPage({
  params,
}: PageProps<"/my-practice/tries/[id]">) {
  const access = await requireAccess("practice.do");
  const attempt = await readOwnTry(access, (await params).id).catch(
    hideRefusal,
  );
  const speaking = attempt.kind === "speaking";
  const { feedback, state } = await readPracticeAi(access, attempt);
  return (
    <>
      <PageHeader
        title={
          attempt.counts
            ? practiceCountText(attempt.counts)
            : "Compare it with the example"
        }
        before={attempt.title}
        after={momentText(attempt.at)}
      />
      <PageBody>
        <PracticeAnswers attempt={attempt} />
        {feedback && (
          <Section title="Feedback by AI">
            <AiPracticeFeedback title={attempt.title} feedback={feedback} />
          </Section>
        )}
        {speaking && !feedback && (
          <Section title="Feedback by AI">
            {state === "ready" ? (
              <AskAi attemptId={attempt.id} />
            ) : (
              <p>{practiceAiText(state)}</p>
            )}
          </Section>
        )}
        <div className="flex flex-col gap-12 tablet:flex-row">
          {attempt.again && (
            <ButtonLink wide href={`/my-practice/${attempt.taskId}`}>
              Try again
            </ButtonLink>
          )}
          <ButtonLink wide variant="secondary" href="/my-practice">
            All practice
          </ButtonLink>
        </div>
      </PageBody>
    </>
  );
}

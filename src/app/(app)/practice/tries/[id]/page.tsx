import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { TextLink } from "@/components/ui/button";
import { momentText } from "@/lib/today";
import { readPractised } from "@/modules/practice";
import { readPracticeAi } from "@/modules/practice-ai";
import { AiPracticeFeedback } from "../../ai-feedback";
import { PracticeAnswers } from "../../answers";
import { practiceCountText } from "../../text";

export const metadata: Metadata = { title: "Practice of a student" };

export default async function PractisedPage({
  params,
}: PageProps<"/practice/tries/[id]">) {
  const access = await requireAccess("practice.manage");
  const attempt = await readPractised(access, (await params).id).catch(
    hideRefusal,
  );
  const { feedback } = await readPracticeAi(access, attempt);
  return (
    <>
      <PageHeader
        title={attempt.studentName}
        before={attempt.title}
        after={`${momentText(attempt.at)}. ${practiceCountText(attempt.counts)}`}
      />
      <PageBody>
        <p>
          <TextLink href={`/practice/${attempt.taskId}`}>
            Back to the practice
          </TextLink>
        </p>
        <PracticeAnswers attempt={attempt} />
        {feedback && (
          <Section title="Feedback by AI">
            <AiPracticeFeedback title={attempt.title} feedback={feedback} />
          </Section>
        )}
      </PageBody>
    </>
  );
}

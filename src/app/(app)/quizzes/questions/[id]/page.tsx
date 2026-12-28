import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { readBank, readQuestion } from "@/modules/quizzes/questions";
import { count } from "../../../batches/text";
import { ArchiveQuestion, QuestionForm } from "../../forms";

export const metadata: Metadata = { title: "Question" };

export default async function QuestionPage({
  params,
}: PageProps<"/quizzes/questions/[id]">) {
  const access = await requireAccess("quizzes.manage");
  const question = await readQuestion(access, (await params).id).catch(
    hideRefusal,
  );
  const { questions } = await readBank(access, question.courseId);
  return (
    <>
      <PageHeader
        title="Question"
        before={question.topic}
        after={
          question.uses > 0
            ? `Used in ${count(question.uses, "quiz", "quizzes")}. A change here does not change them.`
            : "Not used yet"
        }
      />
      <PageBody>
        {question.archived ? (
          <p className="max-w-[40rem] [overflow-wrap:anywhere]">
            {question.prompt}
          </p>
        ) : (
          <QuestionForm
            where={{ id: question.id }}
            question={{
              kind: question.kind,
              topic: question.topic,
              difficulty: question.difficulty,
              prompt: question.prompt,
              choices: question.choices ?? [],
              ...question.key,
            }}
            topics={[...new Set(questions.map((one) => one.topic))]}
          />
        )}
        <Section title={question.archived ? "Restore" : "Put away"}>
          <p>New quizzes do not use an archived question.</p>
          <ArchiveQuestion id={question.id} archived={question.archived} />
        </Section>
      </PageBody>
    </>
  );
}

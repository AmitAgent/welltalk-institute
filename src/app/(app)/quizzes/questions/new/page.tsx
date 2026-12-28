import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { readBank } from "@/modules/quizzes/questions";
import { QuestionForm } from "../../forms";

export const metadata: Metadata = { title: "New question" };

export default async function NewQuestionPage({
  searchParams,
}: PageProps<"/quizzes/questions/new">) {
  const access = await requireAccess("quizzes.manage");
  const { course: asked } = await searchParams;
  const { course, questions } = await readBank(
    access,
    typeof asked === "string" ? asked : undefined,
  ).catch(hideRefusal);
  if (!course) notFound();
  return (
    <>
      <PageHeader title="New question" before={course.name} />
      <PageBody>
        <QuestionForm
          where={{ courseId: course.id }}
          topics={[...new Set(questions.map((question) => question.topic))]}
        />
      </PageBody>
    </>
  );
}

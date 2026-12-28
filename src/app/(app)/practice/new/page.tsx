import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { readBank } from "@/modules/quizzes/questions";
import { PracticeForm } from "../forms";

export const metadata: Metadata = { title: "New practice" };

export default async function NewPracticePage({
  searchParams,
}: PageProps<"/practice/new">) {
  const access = await requireAccess("practice.manage");
  const { course: asked, topic } = await searchParams;
  const { course, questions } = await readBank(
    access,
    typeof asked === "string" ? asked : undefined,
  ).catch(hideRefusal);
  if (!course) notFound();
  return (
    <>
      <PageHeader title="New practice" before={course.name} />
      <PageBody>
        <PracticeForm
          where={{ courseId: course.id }}
          topics={[...new Set(questions.map((question) => question.topic))]}
          topic={typeof topic === "string" ? topic.slice(0, 80) : ""}
        />
      </PageBody>
    </>
  );
}

import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { readTask } from "@/modules/practice";
import { readBank } from "@/modules/quizzes/questions";
import { PracticeForm } from "../../forms";

export const metadata: Metadata = { title: "Edit practice" };

export default async function EditPracticePage({
  params,
}: PageProps<"/practice/[id]/edit">) {
  const access = await requireAccess("practice.manage");
  const task = await readTask(access, (await params).id).catch(hideRefusal);
  const { questions } = await readBank(access, task.courseId);
  return (
    <>
      <PageHeader
        title={task.title}
        before="Edit practice"
        after="Attempts that students handed in keep the old words."
      />
      <PageBody>
        <PracticeForm
          where={{ id: task.id, rev: task.rev }}
          topics={[...new Set(questions.map((question) => question.topic))]}
          task={{
            kind: task.kind,
            title: task.title,
            topic: task.topic,
            seconds: String(task.seconds ?? 60),
            items: task.items.map((item) => ({
              id: item.id,
              prompt: item.prompt,
              choices: [...(item.choices ?? []), "", ""].slice(
                0,
                Math.max(3, item.choices?.length ?? 0),
              ),
              correct: item.choices
                ? item.choices.indexOf(item.accepted[0]!)
                : null,
              accepted: item.accepted.join("\n"),
              example: item.example,
              explanation: item.explanation,
            })),
          }}
        />
      </PageBody>
    </>
  );
}

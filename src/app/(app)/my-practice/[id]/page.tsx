import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { readOwnTask } from "@/modules/practice/student";
import { PRACTICE_KIND_TEXT } from "../../practice/text";
import { TryRows } from "../rows";
import { DoPractice } from "./do";

export const metadata: Metadata = { title: "Practice" };

export default async function DoPracticePage({
  params,
}: PageProps<"/my-practice/[id]">) {
  const access = await requireAccess("practice.do");
  const task = await readOwnTask(access, (await params).id).catch(hideRefusal);
  return (
    <>
      <PageHeader
        title={task.title}
        before={PRACTICE_KIND_TEXT[task.kind]}
        after="Your teacher can see what you hand in. It is not a mark."
      />
      <PageBody>
        <DoPractice
          key={task.rev}
          owner={access.membershipId}
          id={task.id}
          rev={task.rev}
          kind={task.kind}
          seconds={task.seconds}
          items={task.items}
        />
        {task.tries.length > 0 && (
          <Section title="Earlier">
            <TryRows tries={task.tries} />
          </Section>
        )}
      </PageBody>
    </>
  );
}

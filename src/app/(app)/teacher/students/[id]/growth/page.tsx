import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { TextLink } from "@/components/ui/button";
import { readStudentGrowth } from "@/modules/growth";
import {
  Comparisons,
  Steps,
  stepText,
  Timeline,
} from "../../../../growth/profile";
import { PutBack, StepControls } from "./forms";

export const metadata: Metadata = { title: "Growth of a student" };

export default async function StudentGrowthPage({
  params,
  searchParams,
}: PageProps<"/teacher/students/[id]/growth">) {
  const access = await requireAccess();
  const { id } = await params;
  const { name, steps, removed, comparisons, timeline } =
    await readStudentGrowth(access, id).catch(hideRefusal);
  return (
    <>
      <PageHeader
        title={name}
        before="Growth"
        after="What the student sees. Only they and the teachers of their batches can open it."
      />
      <PageBody>
        <p>
          <TextLink href={`/teacher/students/${id}`}>
            Notes and feedback
          </TextLink>
        </p>
        <Steps
          steps={steps}
          controls={(step) =>
            step.reason.from === "assigned" ? (
              <p>
                <TextLink href={`/practice/${step.taskId!}`}>
                  Open the practice
                </TextLink>
              </p>
            ) : (
              <StepControls
                key={step.text}
                studentId={id}
                stepKey={step.key}
                text={stepText(step)}
              />
            )
          }
        />
        {removed.length > 0 && (
          <Section title="Removed suggestions">
            <ul className="max-w-[40rem] divide-y divide-line border-y border-line">
              {removed.map((step) => (
                <li
                  key={step.key}
                  className="flex items-center justify-between gap-16 py-12 [overflow-wrap:anywhere]"
                >
                  <p>
                    {stepText(step)}
                    <br />
                    <span className="text-ink-muted">
                      Removed by {step.changedBy}. The student does not see it.
                    </span>
                  </p>
                  <div className="flex-none">
                    <PutBack studentId={id} stepKey={step.key} />
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        )}
        <Comparisons comparisons={comparisons} />
        <Timeline
          timeline={timeline}
          all={(await searchParams).all === "1"}
          allHref="?all=1"
        />
      </PageBody>
    </>
  );
}

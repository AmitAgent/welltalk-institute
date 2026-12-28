import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { dayText } from "@/lib/dates";
import { readOwnFeedback } from "@/modules/evaluations/student";
import { Feedback } from "../../feedback-text";
import { MarkOpened } from "./mark-opened";

export const metadata: Metadata = { title: "Feedback" };

export default async function OwnFeedbackPage({
  params,
}: PageProps<"/student/feedback/[evaluation]">) {
  const { evaluation } = await params;
  const access = await requireAccess();
  const { feedback, other } = await readOwnFeedback(access, evaluation).catch(
    hideRefusal,
  );
  return (
    <>
      <PageHeader
        title={feedback.title}
        before="Feedback from your teacher"
        after={`${feedback.type}, ${dayText(feedback.heldOn)}`}
      />
      <PageBody>
        <MarkOpened
          shareIds={[feedback, ...other]
            .filter((one) => !one.opened)
            .map((one) => one.shareId)}
        />
        <Section title={feedback.group ? "For your group" : "For you alone"}>
          <Feedback feedback={feedback} />
        </Section>
        {other.length > 0 && (
          <Section
            title={
              feedback.group
                ? "For you alone, from the same activity"
                : "For your group, from the same activity"
            }
          >
            {other.map((one) => (
              <Feedback key={one.id} feedback={one} />
            ))}
          </Section>
        )}
        <div>
          <ButtonLink wide variant="secondary" href="/student">
            See all your feedback
          </ButtonLink>
        </div>
      </PageBody>
    </>
  );
}

import { FeedbackPanel } from "@/components/ui/feedback-panel";
import { dayText } from "@/lib/dates";
import { momentText } from "@/lib/today";
import type { OwnFeedback } from "@/modules/evaluations/student";

/** Said on every piece of feedback, so what the group did is never read as what one student did. */
export const aboutText = ({ group }: OwnFeedback) =>
  group ? `For your whole group, ${group}` : "For you";

export const Feedback = ({ feedback }: { feedback: OwnFeedback }) => (
  <FeedbackPanel
    source={{
      kind: "teacher",
      approvedBy: feedback.approvedBy,
      aiHelped: feedback.aiHelped,
    }}
    title={`${feedback.type}: ${feedback.title}`}
    date={dayText(feedback.heldOn)}
    about={aboutText(feedback)}
    mark={
      feedback.mark
        ? `${feedback.mark.given} out of ${feedback.mark.outOf}${feedback.group ? ", for the group" : ""}`
        : undefined
    }
    correctedOn={feedback.corrected ? momentText(feedback.sharedAt) : undefined}
    didWell={feedback.didWell}
    workOn={feedback.workOn}
    nextStep={feedback.nextStep}
  />
);

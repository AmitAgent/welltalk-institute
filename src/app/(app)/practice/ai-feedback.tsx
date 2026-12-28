import { FeedbackPanel } from "@/components/ui/feedback-panel";
import { momentText } from "@/lib/today";
import type { PracticeAiFeedback } from "@/modules/practice-ai";

const ABOUT = {
  relevance: "Does it answer the prompt",
  structure: "Order of ideas",
  grammar: "Grammar",
  vocabulary: "Words",
};

export const AiPracticeFeedback = ({
  title,
  feedback,
}: {
  title: string;
  feedback: PracticeAiFeedback;
}) => (
  <FeedbackPanel source={{ kind: "ai-practice" }} title={title}>
    <ul className="flex flex-col gap-12">
      {feedback.points.map((point, i) => (
        <li key={i} className="[overflow-wrap:anywhere]">
          <p className="text-14 text-ink-muted">{ABOUT[point.about]}</p>
          <p>
            You wrote: <q>{point.quote}</q>
          </p>
          <p>{point.text}</p>
        </li>
      ))}
    </ul>
    {feedback.tryNext && <p>To try next: {feedback.tryNext}</p>}
    <p className="text-14 text-ink-muted">
      {momentText(feedback.at)}. AI can be wrong. It is not a mark.
    </p>
  </FeedbackPanel>
);

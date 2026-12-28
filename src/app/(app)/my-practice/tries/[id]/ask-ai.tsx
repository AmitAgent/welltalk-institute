"use client";

import { useState } from "react";
import { useRun } from "@/app/use-run";
import { Button } from "@/components/ui/button";
import { FormError } from "@/components/ui/form-error";
import { askAiAction, previewAiAction } from "../../actions";

/** Nothing leaves WellTalk before the student has seen it and pressed Send. */
export function AskAi({ attemptId }: { attemptId: string }) {
  const [text, setText] = useState<string | null>(null);
  const { errors, pending, run } = useRun();
  return (
    <div className="flex max-w-[40rem] flex-col gap-16 rounded-panel border border-dashed border-ink-muted bg-surface p-16">
      {text === null ? (
        <>
          <p>
            AI can say something about the words you wrote. It is not your
            teacher, it can be wrong, and it is not a mark.
          </p>
          <div>
            <Button
              variant="ai"
              wide
              pending={pending && "Preparing the text"}
              onClick={() =>
                run("", async () => {
                  const answer = await previewAiAction(attemptId);
                  if (answer.text !== undefined) setText(answer.text);
                  return answer.errors ?? {};
                })
              }
            >
              Show me what is sent
            </Button>
          </div>
        </>
      ) : (
        <>
          <p>
            Only this text goes to the AI service. Names and numbers that
            WellTalk found are hidden.
          </p>
          <pre
            role="region"
            aria-label="Text to send"
            tabIndex={0}
            className="max-h-[20rem] overflow-auto rounded-control border border-line p-12 font-text whitespace-pre-wrap [overflow-wrap:anywhere]"
          >
            {text}
          </pre>
          <div className="flex flex-col gap-12 tablet:flex-row">
            <Button
              variant="ai"
              wide
              pending={pending && "AI is reading"}
              onClick={() => run("", () => askAiAction(attemptId, text))}
            >
              Send it
            </Button>
            <Button variant="quiet" wide onClick={() => setText(null)}>
              Do not send
            </Button>
          </div>
        </>
      )}
      <FormError>{errors.form ?? errors.ai}</FormError>
    </div>
  );
}

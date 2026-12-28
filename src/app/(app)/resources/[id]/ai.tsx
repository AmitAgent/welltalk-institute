"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Errors } from "@/app/form-state";
import { Button } from "@/components/ui/button";
import { Select, TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { useToast } from "@/components/ui/toast";
import type { ResourceSection, SectionKind } from "@/modules/resources";
import { askMaterialAction, previewMaterialAction } from "../actions";
import { KIND_TEXT } from "../text";

/** What a section can be made from. Pages without text are left out by the server. */
export type AiSource = {
  id: string;
  kind: "description" | "pdf";
  name: string;
  pages: number;
};

export function AiSection({
  id,
  sources,
  section,
  onClose,
}: {
  id: string;
  sources: AiSource[];
  /** Left out for a new one. */
  section?: ResourceSection;
  onClose: () => void;
}) {
  const [kind, setKind] = useState<SectionKind>(section?.kind ?? "vocabulary");
  const [sourceId, setSourceId] = useState(sources[0]!.id);
  const [from, setFrom] = useState("1");
  const [to, setTo] = useState("");
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [waiting, setWaiting] = useState<string | false>(false);
  const router = useRouter();
  const toast = useToast();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (text !== null) heading.current?.focus();
  }, [text]);
  const source = sources.find((one) => one.id === sourceId)!;
  const last = to || String(Math.min(source.pages, Number(from) + 4 || 1));
  const chosen = {
    sourceId,
    fromPage: Number(from),
    toPage: Number(last),
  };
  async function step(busy: string, work: () => Promise<Errors>) {
    if (waiting) return;
    setWaiting(busy);
    setError(undefined);
    try {
      const errors = await work();
      setError(Object.values(errors)[0]);
    } catch {
      setError(
        "The AI cannot be reached right now. Nothing is lost. Write the section by hand, or try again.",
      );
    }
    setWaiting(false);
  }
  const look = () =>
    step("Preparing the text", async () => {
      const answer = await previewMaterialAction(id, chosen);
      if (answer.text !== undefined) setText(answer.text);
      return answer.errors ?? {};
    });
  const send = () =>
    step("AI is writing", async () => {
      const errors = await askMaterialAction(id, {
        ...chosen,
        text: text!,
        kind,
        key: section?.key ?? null,
        rev: section?.rev ?? 0,
        title: section?.title ?? KIND_TEXT[kind],
      });
      if (Object.keys(errors).length > 0) setText(null);
      else {
        toast("AI draft added. Check it before you approve");
        onClose();
        router.refresh();
      }
      return errors;
    });
  return (
    <section
      aria-label={
        section ? `Draft ${section.title} again with AI` : "Draft with AI"
      }
      className="flex max-w-[40rem] flex-col gap-16 rounded-panel border border-dashed border-ink-muted bg-surface p-16"
    >
      {text === null ? (
        <>
          {section ? (
            <p>
              The items that AI wrote in this section are replaced, also those
              you changed. The items you wrote yourself stay, and so do the
              other sections.
            </p>
          ) : (
            <Select
              label="What should AI draft?"
              value={kind}
              onChange={(event) => setKind(event.target.value as SectionKind)}
            >
              {Object.entries(KIND_TEXT).map(([value, name]) => (
                <option key={value} value={value}>
                  {name}
                </option>
              ))}
            </Select>
          )}
          <Select
            label="From"
            value={sourceId}
            onChange={(event) => {
              setSourceId(event.target.value);
              setFrom("1");
              setTo("");
            }}
          >
            {sources.map((one) => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </Select>
          {source.pages > 1 && (
            <div className="grid grid-cols-2 gap-16">
              <TextField
                label="First page"
                inputMode="numeric"
                autoComplete="off"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
              />
              <TextField
                label="Last page"
                inputMode="numeric"
                autoComplete="off"
                value={last}
                onChange={(event) => setTo(event.target.value)}
              />
            </div>
          )}
          <FormError>{error}</FormError>
          <div className="flex flex-col gap-12 tablet:flex-row">
            <Button
              variant="ai"
              wide
              pending={waiting}
              onClick={() => void look()}
            >
              Show me the text first
            </Button>
            <Button variant="quiet" wide onClick={onClose}>
              Cancel
            </Button>
          </div>
        </>
      ) : (
        <>
          <h3
            ref={heading}
            tabIndex={-1}
            className="font-text text-18 outline-none"
          >
            This text goes to the AI
          </h3>
          <p>
            WellTalk has taken out names, contacts and ages it knows, but the
            check is not perfect. Read it before you send it.
          </p>
          <div
            tabIndex={0}
            role="region"
            aria-label="Text to send"
            className="max-h-[50vh] overflow-y-auto border-y border-line py-12 whitespace-pre-wrap [overflow-wrap:anywhere]"
          >
            {text}
          </div>
          <div className="flex flex-col gap-12 tablet:flex-row">
            <Button
              variant="ai"
              wide
              pending={waiting}
              onClick={() => void send()}
            >
              Send this text to the AI
            </Button>
            <Button variant="quiet" wide onClick={() => setText(null)}>
              Do not send
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

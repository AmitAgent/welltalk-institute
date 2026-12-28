"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { ResourceSection } from "@/modules/resources";
import { RemoveSection, SectionForm } from "../forms";
import { KIND_TEXT } from "../text";

/** Such as "Page 3" for a PDF. */
export type PlaceNames = Record<string, "description" | "pdf">;

export function SectionView({
  section,
  sources,
}: {
  section: ResourceSection;
  sources: PlaceNames;
}) {
  return (
    <>
      <div>
        <h3 className="text-18">{section.title}</h3>
        {section.title !== KIND_TEXT[section.kind] && (
          <p className="text-ink-muted">{KIND_TEXT[section.kind]}</p>
        )}
      </div>
      {section.items.length === 0 && (
        <p className="text-ink-muted">Nothing here yet.</p>
      )}
      <ol className="flex list-decimal flex-col gap-12 pl-24 [overflow-wrap:anywhere]">
        {section.items.map((item) => (
          <li key={item.id}>
            <p className="whitespace-pre-wrap">{item.text}</p>
            {item.more && (
              <p className="whitespace-pre-wrap text-ink-muted">{item.more}</p>
            )}
            {item.place && (
              <p className="text-14">
                {sources[item.place.sourceId] === "pdf"
                  ? `Page ${item.place.page}`
                  : "Your description"}
                :{" "}
                <q className="bg-brand-soft box-decoration-clone px-4 [quotes:none]">
                  {item.place.quote}
                </q>
              </p>
            )}
          </li>
        ))}
      </ol>
      {section.removed.length > 0 && (
        <div>
          <p className="font-semibold">Removed. Students will not see this</p>
          <ul className="flex flex-col gap-4">
            {section.removed.map(({ text, why }, i) => (
              <li key={i}>
                <s>{text}</s> <span className="text-ink-muted">{why}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

export function DraftSection({
  id,
  section,
  sources,
}: {
  id: string;
  section: ResourceSection;
  sources: PlaceNames;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <article
      className={`flex flex-col gap-16 rounded-panel drawn-line bg-surface p-16 ${section.ai ? "border-dashed border-ink-muted" : "border-line"}`}
    >
      {section.ai && (
        <p className="flex flex-wrap justify-between gap-x-12">
          <strong>AI draft</strong>
          <span className="text-ink-muted">Students cannot see this yet</span>
        </p>
      )}
      {editing ? (
        <SectionForm
          id={id}
          section={section}
          onClose={() => setEditing(false)}
        />
      ) : (
        <>
          <SectionView section={section} sources={sources} />
          <div className="flex flex-col gap-12 tablet:flex-row tablet:items-start">
            <Button variant="secondary" wide onClick={() => setEditing(true)}>
              Edit<span className="sr-only"> {section.title}</span>
            </Button>
            <div>
              <RemoveSection id={id} section={section} />
            </div>
          </div>
        </>
      )}
    </article>
  );
}

export function AddSection({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  return open ? (
    <SectionForm id={id} onClose={() => setOpen(false)} />
  ) : (
    <div>
      <Button variant="secondary" wide onClick={() => setOpen(true)}>
        Write a section
      </Button>
    </div>
  );
}

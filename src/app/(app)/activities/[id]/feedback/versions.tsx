import { Badge } from "@/components/ui/badge";
import { OriginalNote } from "@/components/ui/feedback-panel";
import { momentText } from "@/lib/today";
import type {
  AiDetails,
  FeedbackVersion,
} from "@/modules/evaluations/feedback";
import type { NoteVersion } from "@/modules/evaluations/notes";

export const Note = ({ note }: { note: NoteVersion }) => (
  <div className="flex flex-col gap-8 [overflow-wrap:anywhere]">
    {note.note ? (
      <p className="whitespace-pre-wrap">
        <OriginalNote>{note.note}</OriginalNote>
      </p>
    ) : (
      <p className="text-ink-muted">No words</p>
    )}
    {(note.tags.length > 0 || note.mark !== null) && (
      <p>
        {[
          note.tags.join(", "),
          note.mark !== null && `Mark ${note.mark} out of ${note.maxMark}`,
        ]
          .filter(Boolean)
          .join(". ")}
      </p>
    )}
    <p className="text-14 text-ink-muted">
      {note.version === 1 ? "Written" : "Corrected"} by {note.by},{" "}
      {momentText(note.at)}.{note.reason && ` Reason: ${note.reason}`}
    </p>
  </div>
);

const STATUS = {
  draft: ["Draft", "draft"],
  approved: ["Shared", "approved"],
  rejected: ["Rejected", "neutral"],
  replaced: ["Replaced", "neutral"],
} as const;

export const Version = ({
  version,
  note,
  ai,
}: {
  version: FeedbackVersion;
  note: NoteVersion;
  /** Left out in the history, which says only that AI helped. */
  ai?: AiDetails;
}) => {
  const [text, tone] = STATUS[version.status];
  return (
    <li className="flex flex-col gap-8 py-16 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-baseline justify-between gap-12">
        <strong>Version {version.version}</strong>
        <Badge tone={tone}>{text}</Badge>
      </div>
      <p className="text-14 text-ink-muted">
        {version.source === "ai"
          ? "Wording by AI, asked for"
          : version.aiHelped
            ? "Changed from an AI draft"
            : "Written"}{" "}
        by {version.by}, {momentText(version.at)}. From version {note.version}{" "}
        of the note.
        {ai && ` Model: ${ai.model}.`}
        {version.reason && ` Reason: ${version.reason}`}
      </p>
      {(
        [
          ["Did well", version.didWell],
          ["Work on", version.workOn],
          ["Next step", version.nextStep],
        ] as const
      ).map(
        ([label, words]) =>
          words && (
            <p key={label} className="whitespace-pre-wrap">
              <span className="text-ink-muted">{label}: </span>
              {words}
            </p>
          ),
      )}
    </li>
  );
};

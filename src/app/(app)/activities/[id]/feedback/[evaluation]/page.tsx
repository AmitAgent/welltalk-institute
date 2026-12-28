import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { FeedbackPanel, OriginalNote } from "@/components/ui/feedback-panel";
import { AccessError } from "@/modules/access";
import { readActivity } from "@/modules/activities";
import { aiState } from "@/modules/evaluations/ai-draft";
import {
  readEvaluation,
  type AiDetails,
  type FeedbackVersion,
} from "@/modules/evaluations/feedback";
import type { NoteVersion } from "@/modules/evaluations/notes";
import { momentText } from "@/lib/today";
import { stepOf } from "../../../text";
import { FeedbackForm } from "../form";

export const metadata: Metadata = { title: "Feedback" };

const EMPTY = { didWell: "", workOn: "", nextStep: "" };

const Note = ({ note }: { note: NoteVersion }) => (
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

const Version = ({
  version,
  note,
  ai,
}: {
  version: FeedbackVersion;
  note: NoteVersion;
  ai: AiDetails | undefined;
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

export default async function FeedbackPage({
  params,
}: PageProps<"/activities/[id]/feedback/[evaluation]">) {
  const access = await requireAccess();
  const { id, evaluation: evaluationId } = await params;
  const { activity, target, notes, feedback, ai } = await readEvaluation(
    access,
    evaluationId,
  ).catch(hideRefusal);
  if (activity.id !== id) hideRefusal(new AccessError("not_found"));
  const { targets } = await readActivity(access, id).catch(hideRefusal);

  const note = notes.at(-1)!;
  const draft = feedback.findLast((v) => v.status === "draft");
  const shared = feedback.findLast((v) => v.sharedAt);
  const newest = draft ?? shared;
  const hasWords = /\p{L}/u.test(note.note);
  const canAsk = await aiState(access);
  const behind = newest && newest.noteId !== note.id;
  const place = targets.findIndex((t) => t.id === target.id);
  // The next one down the list, then from the top again.
  const next = [...targets.slice(place + 1), ...targets.slice(0, place)].find(
    (t) => ["noted", "draft"].includes(stepOf(t)),
  );
  return (
    <>
      <PageHeader
        title={target.name}
        before={`${activity.title}, ${activity.batchName}`}
        after={target.detail}
      />
      <PageBody>
        <Section
          title="The note, kept as written"
          end={
            !activity.archived && (
              <TextLink
                href={`/activities/${id}/notes?for=${target.kind}:${target.id}`}
              >
                Open the note
              </TextLink>
            )
          }
        >
          {notes.map((version) => (
            <Note key={version.id} note={version} />
          ))}
        </Section>
        {shared && (
          <Section
            title={
              target.kind === "group"
                ? "What the group sees"
                : "What the student sees"
            }
          >
            <FeedbackPanel
              source={{
                kind: "teacher",
                approvedBy: shared.decidedBy!,
                aiHelped: shared.aiHelped,
              }}
              title={
                target.kind === "group"
                  ? `For the whole group, ${target.name}`
                  : `For ${target.name} only`
              }
              date={momentText(shared.sharedAt!)}
              {...pick(shared)}
            />
          </Section>
        )}
        {!activity.archived && (
          <Section
            title={
              shared
                ? draft
                  ? "Your change, not shared yet"
                  : "Something to correct?"
                : draft
                  ? draft.source === "ai"
                    ? "Check before sending"
                    : "Draft. Students cannot see it"
                  : "Write the feedback"
            }
          >
            {behind && (
              <p>
                The note was corrected after this was written. Check that the
                words still fit.
              </p>
            )}
            <FeedbackForm
              key={feedback.map((v) => v.id + v.status).join()}
              id={evaluationId}
              readers={
                target.kind === "group"
                  ? `everyone in ${target.name}`
                  : target.name
              }
              first={newest ? pick(newest) : EMPTY}
              reason={draft?.reason ?? ""}
              basedOn={newest?.id ?? null}
              seen={feedback.at(-1)?.version ?? 0}
              draftId={draft?.id ?? null}
              shared={!!shared}
              aiState={canAsk === "off" || hasWords ? canAsk : "no_words"}
              aiDraft={draft ? (ai.get(draft.id) ?? null) : null}
            />
          </Section>
        )}
        <div className="flex flex-col gap-12 tablet:flex-row">
          {next && !draft && shared && (
            <ButtonLink
              wide
              href={`/activities/${id}/feedback/${next.state!.id}`}
            >
              Next: {next.name}
            </ButtonLink>
          )}
          <ButtonLink wide variant="secondary" href={`/activities/${id}`}>
            Back to the activity
          </ButtonLink>
        </div>
        {feedback.length > 0 && (
          <Section title="Every version">
            <ol className="divide-y divide-line border-y border-line">
              {feedback.toReversed().map((version) => (
                <Version
                  key={version.id}
                  version={version}
                  ai={ai.get(version.id)}
                  note={notes.find((n) => n.id === version.noteId)!}
                />
              ))}
            </ol>
          </Section>
        )}
      </PageBody>
    </>
  );
}

const pick = ({ didWell, workOn, nextStep }: FeedbackVersion) => ({
  didWell,
  workOn,
  nextStep,
});

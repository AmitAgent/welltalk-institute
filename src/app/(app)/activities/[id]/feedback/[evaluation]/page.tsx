import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { CopyText } from "@/components/ui/copy-text";
import { FeedbackPanel } from "@/components/ui/feedback-panel";
import { AccessError } from "@/modules/access";
import { readActivity } from "@/modules/activities";
import { aiState } from "@/modules/evaluations/ai-draft";
import {
  readEvaluation,
  type FeedbackVersion,
} from "@/modules/evaluations/feedback";
import { getEnv } from "@/lib/env";
import { momentText } from "@/lib/today";
import { stepOf } from "../../../text";
import { FeedbackForm } from "../form";
import { Note, Version } from "../versions";

export const metadata: Metadata = { title: "Feedback" };

const EMPTY = { didWell: "", workOn: "", nextStep: "" };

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
  const canAsk = await aiState(access, evaluationId).catch(hideRefusal);
  const behind = newest && newest.noteId !== note.id;
  // The Director can hide one of the two kinds after a group activity. The teacher must not think it is read.
  const hidden =
    activity.mode === "group" &&
    activity.groupFeedback === (target.kind === "group" ? "own" : "group");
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
        {hidden && (
          <p>
            <strong>Students do not see this feedback now.</strong> In{" "}
            {activity.batchName} the Director shows{" "}
            {target.kind === "group"
              ? "only each student's own feedback"
              : "only the group's feedback"}{" "}
            after a group activity. You can still write and approve it.
          </p>
        )}
        {shared && (
          <Section
            title={
              hidden
                ? "Approved, but hidden from students"
                : target.kind === "group"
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
            {!hidden && (
              <>
                <CopyText
                  label={
                    target.kind === "group"
                      ? `Link for the members of ${target.name}`
                      : `Link for ${target.name}`
                  }
                  text={new URL(
                    `/feedback/${evaluationId}`,
                    getEnv().APP_URL,
                  ).toString()}
                  button="Copy link for WhatsApp"
                  variant="secondary"
                />
                <p className="text-ink-muted">
                  Paste it yourself. It shows nothing without signing in, and
                  only to{" "}
                  {target.kind === "group"
                    ? "the members who took part"
                    : "this student"}
                  .
                </p>
              </>
            )}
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
              aiState={canAsk === "ready" && !hasWords ? "no_words" : canAsk}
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

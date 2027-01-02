import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { readNotes } from "@/modules/evaluations/notes";
import { NotePad } from "./note-pad";

export const metadata: Metadata = { title: "Notes" };

/** Offered when the activity says nothing about what to look at. The teacher's own list replaces them. */
const TAGS = [
  "Content",
  "Fluency",
  "Grammar",
  "Vocabulary",
  "Expression",
  "Body language",
  "Teamwork",
];

export default async function NotesPage({
  params,
  searchParams,
}: PageProps<"/activities/[id]/notes">) {
  const access = await requireAccess();
  const { id, title, batchName, criteria, maxMark, targets } = await readNotes(
    access,
    (await params).id,
  ).catch(hideRefusal);
  const wanted = (await searchParams).for;
  if (targets.length === 0)
    return (
      <>
        <PageHeader title="Nobody took part" before={title} />
        <PageBody>
          <EmptyState
            title="There is nobody to write about"
            action={
              <ButtonLink href={`/activities/${id}`}>
                Back to the activity
              </ButtonLink>
            }
          >
            Everyone on the list is marked absent, or the list is empty.
          </EmptyState>
        </PageBody>
      </>
    );
  const first =
    targets.find((t) => `${t.kind}:${t.id}` === wanted) ??
    targets.find((t) => t.expected && t.saved.version === 0) ??
    targets[0]!;
  return (
    <NotePad
      owner={access.membershipId}
      activity={{ id, title, batchName, maxMark }}
      tags={criteria.length > 0 ? criteria : TAGS}
      targets={targets}
      start={`${first.kind}:${first.id}`}
    />
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { dayText } from "@/lib/dates";
import { readOverview, type Overview } from "@/modules/overview";
import type { Person } from "@/modules/people";
import { count, teachersText } from "../../../batches/text";
import { NEED_TEXT, rolesText, statusText } from "../../../people/text";
import { isNeed, NEEDS, type Need } from "../../text";

export const metadata: Metadata = { title: "What needs you" };

const people = (list: Person[], detail: (person: Person) => string) =>
  list.map((person) => (
    <PersonRow
      key={person.id}
      name={person.name}
      href={`/people/${person.id}`}
      detail={detail(person)}
    />
  ));

const ROWS: Record<Need, (overview: Overview) => React.ReactNode> = {
  "late-feedback": ({ late }) =>
    late.map((activity) => (
      <PersonRow
        key={activity.id}
        name={activity.title}
        detail={`${activity.batchName}, ${dayText(activity.heldOn)}. ${teachersText(activity.teachers)}.`}
        end={`${activity.notes} waiting`}
      />
    )),
  "missing-details": ({ missingDetails }) =>
    people(missingDetails, (person) => NEED_TEXT[person.needs!]),
  "no-teacher": ({ withoutTeacher }) =>
    withoutTeacher.map((batch) => (
      <PersonRow
        key={batch.id}
        name={batch.name}
        detail={count(batch.students, "student")}
        end={
          <TextLink href={`/batches/${batch.id}/teachers/new`}>
            Add<span className="sr-only"> a teacher to {batch.name}</span>
          </TextLink>
        }
      />
    )),
  "no-batch": ({ withoutBatch }) =>
    people(withoutBatch, (person) => statusText(person)),
  "no-login": ({ withoutLogin }) =>
    people(
      withoutLogin,
      (person) =>
        `${rolesText(person.roles)}. ${statusText({ ...person, needs: null })}.`,
    ),
};

export default async function NeedPage({
  params,
}: PageProps<"/director/needs/[need]">) {
  const { need } = await params;
  const access = await requireAccess("home.director");
  if (!isNeed(need)) notFound();
  const overview = await readOverview(access);
  const size = NEEDS[need].size(overview);
  return (
    <>
      <PageHeader
        title={NEEDS[need].title(size)}
        before="What needs you"
        after={size > 0 ? NEEDS[need].why : undefined}
      />
      <PageBody>
        {size === 0 ? (
          <p>This is settled. Nothing is left to do here.</p>
        ) : (
          <RowList>{ROWS[need](overview)}</RowList>
        )}
        <div>
          <ButtonLink wide variant="secondary" href="/director">
            Back to the overview
          </ButtonLink>
        </div>
      </PageBody>
    </>
  );
}

import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { Facts } from "@/components/ui/facts";
import { dayText, isUnder18 } from "@/lib/dates";
import { today } from "@/lib/today";
import { placesOfPerson, type Place } from "@/modules/batches";
import { readPerson } from "@/modules/people";
import { datesText } from "../../batches/text";
import { rolesText, STATUS_TEXT } from "../text";
import { AccessForm, InvitationForm, ResetForm } from "./forms";

// Not the person's name: browser history would keep it.
export const metadata: Metadata = { title: "Person" };

const Batches = ({
  title,
  kind,
  places,
}: {
  title: string;
  kind: "teachers" | "students";
  places: Place[];
}) =>
  places.length > 0 && (
    <Section title={title}>
      <RowList>
        {places.map((place) => (
          <PersonRow
            key={place.id}
            name={place.batchName}
            href={`/batches/${place.batchId}/${kind}/${place.id}`}
            detail={datesText(place.startsOn, place.lastDay)}
            end={
              PLACE_NOTE[place.when] && <Badge>{PLACE_NOTE[place.when]}</Badge>
            }
          />
        ))}
      </RowList>
    </Section>
  );
const PLACE_NOTE = { now: null, later: "Not started", before: "Ended" };

export default async function PersonPage({
  params,
}: PageProps<"/people/[id]">) {
  const access = await requireAccess();
  const { id } = await params;
  const person = await readPerson(access, id).catch(hideRefusal);
  const { teaches, studies } = await placesOfPerson(access, id);
  const self = person.id === access.membershipId;
  const born = person.student?.dateOfBirth;
  const under18 = !!born && isUnder18(born, today());
  const removed = person.status === "removed";
  const active = person.status === "active";
  return (
    <>
      <PageHeader
        title={person.name}
        after={rolesText(person.roles)}
        action={
          <ButtonLink wide variant="secondary" href={`/people/${id}/edit`}>
            Edit
          </ButtonLink>
        }
      />
      <PageBody>
        <Section title="Sign-in">
          <p>
            <strong>{STATUS_TEXT[person.status]}</strong>
            <br />
            {person.email ?? "No email"}
          </p>
          {!active && !removed && (
            <InvitationForm
              id={person.id}
              again={person.status !== "no_login"}
            />
          )}
          {active &&
            !self &&
            (person.roles.includes("director") ? (
              <p>
                A Director&apos;s password can only be reset on the server, so
                that one Director cannot take over another&apos;s account.
              </p>
            ) : (
              <ResetForm id={person.id} />
            ))}
          {self && <p>This is you. Change your password in Account.</p>}
        </Section>
        {person.roles.includes("student") && (
          <Section title="Details">
            <Facts
              facts={[
                ["Phone", person.student?.phone],
                [
                  "Date of birth",
                  born && `${dayText(born)}${under18 ? ", under 18" : ""}`,
                ],
                ...(under18
                  ? ([
                      ["Parent's name", person.student?.guardianName],
                      ["Parent's phone", person.student?.guardianPhone],
                    ] as const)
                  : []),
              ]}
            />
          </Section>
        )}
        <Batches title="Teaches" kind="teachers" places={teaches} />
        <Batches title="Batches" kind="students" places={studies} />
        {!self && (
          <Section title="Access">
            <AccessForm id={person.id} name={person.name} removed={removed} />
          </Section>
        )}
      </PageBody>
    </>
  );
}

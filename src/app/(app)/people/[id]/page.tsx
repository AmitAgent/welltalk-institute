import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { ButtonLink, TextLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { Facts } from "@/components/ui/facts";
import { dayText, isUnder18 } from "@/lib/dates";
import { momentText, today } from "@/lib/today";
import { placesOfPerson, type Place } from "@/modules/batches";
import { listConsents, readPerson } from "@/modules/people";
import { datesText } from "../../batches/text";
import { METHOD_TEXT, RELATIONSHIP_TEXT, rolesText, statusText } from "../text";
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
  const consents = await listConsents(access, id);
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
            <strong>{statusText(person)}</strong>
            <br />
            {person.email ?? "No email"}
          </p>
          {!removed && person.needs && (
            <>
              <p>
                {person.needs === "birth_date"
                  ? "Until you record their date of birth, they cannot be invited or sign in."
                  : "They are under 18. Until you record a parent's consent, they cannot be invited or sign in."}
              </p>
              <div>
                {person.needs === "birth_date" ? (
                  <ButtonLink wide href={`/people/${id}/edit`}>
                    Add date of birth
                  </ButtonLink>
                ) : (
                  <ButtonLink wide href={`/people/${id}/consent`}>
                    Record consent
                  </ButtonLink>
                )}
              </div>
            </>
          )}
          {!active && !removed && !person.needs && (
            <InvitationForm
              id={person.id}
              again={person.status !== "no_login"}
            />
          )}
          {active &&
            !self &&
            !person.needs &&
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
        {(consents.length > 0 || under18) && (
          <Section
            title="Parent's consent"
            end={
              consents.at(-1)?.event === "given" && (
                <TextLink href={`/people/${id}/consent`}>Withdraw</TextLink>
              )
            }
          >
            {consents.length === 0 ? (
              <p>No consent is recorded.</p>
            ) : (
              <RowList>
                {consents.toReversed().map((consent) => (
                  <PersonRow
                    key={consent.id}
                    name={`${consent.event === "given" ? "Given" : "Withdrawn"} on ${dayText(consent.happenedOn)}`}
                    detail={`${consent.guardianName}, ${RELATIONSHIP_TEXT[consent.relationship].toLowerCase()}. ${METHOD_TEXT[consent.method]}. Wording ${consent.wordingVersion}. Recorded by ${consent.recordedBy} on ${momentText(consent.recordedAt)}.`}
                  />
                ))}
              </RowList>
            )}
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

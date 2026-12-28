import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { readPerson } from "@/modules/people";
import { rolesText, STATUS_TEXT } from "../text";
import { AccessForm, InvitationForm, ResetForm } from "./forms";

// Not the person's name: browser history would keep it.
export const metadata: Metadata = { title: "Person" };

export default async function PersonPage({
  params,
}: PageProps<"/people/[id]">) {
  const access = await requireAccess();
  const { id } = await params;
  const person = await readPerson(access, id).catch(hideRefusal);
  const self = person.id === access.membershipId;
  const removed = person.status === "removed";
  const active = person.status === "active";
  return (
    <>
      <PageHeader title={person.name} after={rolesText(person.roles)} />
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
              needsEmail={!person.email}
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
        {!self && (
          <Section title="Access">
            <AccessForm id={person.id} name={person.name} removed={removed} />
          </Section>
        )}
      </PageBody>
    </>
  );
}

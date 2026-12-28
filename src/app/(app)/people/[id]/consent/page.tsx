import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { TextLink } from "@/components/ui/button";
import { today } from "@/lib/today";
import { listConsents, readPerson } from "@/modules/people";
import {
  CONSENT_WORDINGS,
  CURRENT_WORDING,
} from "@/modules/people/consent-wording";
import { ConsentForm } from "./form";

export const metadata: Metadata = { title: "Parent's consent" };

export default async function ConsentPage({
  params,
}: PageProps<"/people/[id]/consent">) {
  const access = await requireAccess();
  const { id } = await params;
  const person = await readPerson(access, id).catch(hideRefusal);
  const last = (await listConsents(access, id)).at(-1);
  const event = last?.event === "given" ? "withdrawn" : "given";
  if (event === "given" && person.needs !== "consent") notFound();
  return (
    <>
      <PageHeader
        title={event === "given" ? "Record consent" : "Withdraw consent"}
        after={person.name}
      />
      <PageBody>
        <TextLink href={`/people/${id}`}>Back to their record</TextLink>
        {event === "given" ? (
          <Section title="What the parent agrees to">
            <p className="max-w-[40rem] rounded-panel border border-line bg-surface p-16">
              {CONSENT_WORDINGS[CURRENT_WORDING]}
            </p>
            <p className="text-ink-muted">Wording: {CURRENT_WORDING}</p>
          </Section>
        ) : (
          <p className="max-w-[40rem]">
            They are signed out everywhere at once, and cannot sign in until a
            parent agrees again. The earlier record stays in the history.
          </p>
        )}
        <Section title="Record">
          <ConsentForm
            id={id}
            event={event}
            guardianName={
              last?.guardianName ?? person.student?.guardianName ?? ""
            }
            today={today()}
            wordingVersion={CURRENT_WORDING}
          />
        </Section>
      </PageBody>
    </>
  );
}

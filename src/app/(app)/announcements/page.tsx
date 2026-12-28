import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { momentText } from "@/lib/today";
import { can } from "@/modules/access";
import { listAnnouncements, listManaged } from "@/modules/announcements";
import { AnnouncementRows } from "./list";
import { forText, STATE_TEXT } from "./text";

export const metadata: Metadata = { title: "Announcements" };

export default async function AnnouncementsPage() {
  const access = await requireAccess("announcements.read");
  const writes = can(access, "announcements.write");
  const list = await listAnnouncements(access);
  const managed = writes ? await listManaged(access) : [];
  return (
    <>
      <PageHeader
        title="Announcements"
        action={
          writes && (
            <ButtonLink wide variant="secondary" href="/announcements/new">
              New announcement
            </ButtonLink>
          )
        }
      />
      <PageBody>
        {(list.length > 0 || managed.length === 0) && (
          <Section title="For you">
            {list.length > 0 ? (
              <AnnouncementRows list={list} />
            ) : (
              <EmptyState title="Nothing now">
                What your institute tells you appears here.
              </EmptyState>
            )}
          </Section>
        )}
        {managed.length > 0 && (
          <Section
            title={
              can(access, "announcements.write_everyone")
                ? "All announcements"
                : "Written by you"
            }
          >
            <RowList>
              {managed.map((one) => (
                <PersonRow
                  key={one.id}
                  name={one.versions.at(-1)!.title}
                  href={`/announcements/${one.id}`}
                  detail={`${forText(one.batchName)}. ${one.versions[0]!.by}, ${momentText(one.versions[0]!.at)}. ${STATE_TEXT[one.state]}.`}
                  end={`${one.opened} of ${one.audience} opened it`}
                />
              ))}
            </RowList>
          </Section>
        )}
      </PageBody>
    </>
  );
}

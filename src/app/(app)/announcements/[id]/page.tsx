import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { CopyText } from "@/components/ui/copy-text";
import { dayText } from "@/lib/dates";
import { momentText } from "@/lib/today";
import { readAnnouncement } from "@/modules/announcements";
import { forText, INSIDE_ONLY, STATE_TEXT } from "../text";
import { MarkOpened, TakeDown } from "./client";

export const metadata: Metadata = { title: "Announcement" };

export default async function AnnouncementPage({
  params,
}: PageProps<"/announcements/[id]">) {
  const { id } = await params;
  const access = await requireAccess("announcements.read");
  const { own, managed } = await readAnnouncement(access, id).catch(
    hideRefusal,
  );
  const last = managed?.versions.at(-1);
  const { title, text, by } = (own ?? last)!;
  const published = own?.at ?? managed!.versions[0]!.at;
  const correctedAt =
    own?.correctedAt ?? (last && last.version > 1 ? last.at : null);
  return (
    <>
      <PageHeader
        title={title}
        before={`Announcement for ${forText((own ?? managed)!.batchName).replace("Everyone", "everyone")}`}
        after={`From ${by}, ${momentText(published)}.${correctedAt ? ` Corrected ${momentText(correctedAt)}.` : ""}`}
      />
      <PageBody>
        {own && !own.opened && <MarkOpened versionId={own.versionId} />}
        <p className="max-w-[40rem] whitespace-pre-line [overflow-wrap:anywhere]">
          {text}
        </p>
        {managed && last && (
          <>
            <Section title="Who has opened it">
              <p>
                {managed.opened} of {managed.audience}. You see how many, not
                who.
              </p>
              <p className="flex flex-wrap items-center gap-8">
                <Badge>{STATE_TEXT[managed.state]}</Badge>
                {last.lastDay && `Last day: ${dayText(last.lastDay)}`}
              </p>
            </Section>
            <Section title="For WhatsApp">
              <p>{INSIDE_ONLY} You can copy the text and send it by hand.</p>
              <CopyText
                open
                label="Title and text"
                button="Copy text"
                variant="secondary"
                text={`${last.title}\n\n${last.text}`}
              />
            </Section>
            {managed.state !== "taken_down" && (
              <Section title="Change">
                <div className="flex flex-col items-start gap-12 tablet:flex-row">
                  <ButtonLink
                    wide
                    variant="secondary"
                    href={`/announcements/${managed.id}/edit`}
                  >
                    Correct it
                  </ButtonLink>
                  <TakeDown id={managed.id} />
                </div>
              </Section>
            )}
            {managed.versions.length > 1 && (
              <Section title="Earlier versions">
                <ul className="divide-y divide-line border-y border-line">
                  {managed.versions
                    .slice(0, -1)
                    .reverse()
                    .map((version) => (
                      <li
                        key={version.id}
                        className="flex flex-col gap-4 py-12 [overflow-wrap:anywhere]"
                      >
                        <strong>{version.title}</strong>
                        <p className="whitespace-pre-line">{version.text}</p>
                        <p className="text-ink-muted">
                          {version.by}, {momentText(version.at)}
                        </p>
                      </li>
                    ))}
                </ul>
                <p className="text-ink-muted">Readers see only the newest.</p>
              </Section>
            )}
          </>
        )}
        <div>
          <ButtonLink wide variant="secondary" href="/announcements">
            See all announcements
          </ButtonLink>
        </div>
      </PageBody>
    </>
  );
}

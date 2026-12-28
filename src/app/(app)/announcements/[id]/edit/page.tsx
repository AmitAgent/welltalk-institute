import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { readAnnouncement } from "@/modules/announcements";
import { AnnouncementForm } from "../../form";
import { forText } from "../../text";

export const metadata: Metadata = { title: "Correct an announcement" };

export default async function EditAnnouncementPage({
  params,
}: PageProps<"/announcements/[id]/edit">) {
  const { id } = await params;
  const access = await requireAccess("announcements.write");
  const { managed } = await readAnnouncement(access, id).catch(hideRefusal);
  if (!managed || managed.state === "taken_down") notFound();
  const last = managed.versions.at(-1)!;
  const to = managed.batchId ?? "everyone";
  return (
    <>
      <PageHeader
        title="Correct an announcement"
        after="The earlier version is kept. Readers see that it was corrected, and it is new to them again."
      />
      <PageBody>
        <AnnouncementForm
          places={{
            everyone: !managed.batchId,
            batches: managed.batchId
              ? [{ id: managed.batchId, name: forText(managed.batchName) }]
              : [],
          }}
          old={{
            id: managed.id,
            to,
            title: last.title,
            text: last.text,
            lastDay: last.lastDay ?? "",
            seen: last.version,
          }}
        />
      </PageBody>
    </>
  );
}

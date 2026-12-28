import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { EmptyState } from "@/components/ui/states";
import { readPlacesToWrite } from "@/modules/announcements";
import { AnnouncementForm } from "../form";

export const metadata: Metadata = { title: "New announcement" };

export default async function NewAnnouncementPage() {
  const access = await requireAccess("announcements.write");
  const places = await readPlacesToWrite(access);
  return (
    <>
      <PageHeader title="New announcement" />
      <PageBody>
        {!places.everyone && places.batches.length === 0 ? (
          <EmptyState title="You have no batches">
            The Director adds you to one.
          </EmptyState>
        ) : (
          <AnnouncementForm places={places} />
        )}
      </PageBody>
    </>
  );
}

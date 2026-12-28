import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { listTaughtBatches } from "@/modules/batches";
import { NewResourceForm } from "../forms";

export const metadata: Metadata = { title: "New material" };

export default async function NewResourcePage() {
  const access = await requireAccess("resources.manage");
  const batches = await listTaughtBatches(access);
  if (batches.length === 0) notFound();
  return (
    <>
      <PageHeader title="New material" />
      <PageBody>
        <NewResourceForm
          batches={batches.map(({ id, name }) => ({ id, name }))}
        />
      </PageBody>
    </>
  );
}

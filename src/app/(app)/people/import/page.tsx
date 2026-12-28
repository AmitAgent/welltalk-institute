import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { ImportForm } from "./form";

export const metadata: Metadata = { title: "Import students" };

export default async function ImportPage() {
  await requireAccess("people.import");
  return (
    <>
      <PageHeader
        title="Import students"
        after="You see every row before anything is saved"
      />
      <PageBody>
        <ImportForm />
      </PageBody>
    </>
  );
}

import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { today } from "@/lib/today";
import { NewPersonForm } from "./form";

export const metadata: Metadata = { title: "Add person" };

export default async function NewPersonPage() {
  await requireAccess("people.create");
  return (
    <>
      <PageHeader title="Add person" />
      <PageBody>
        <NewPersonForm today={today()} />
      </PageBody>
    </>
  );
}

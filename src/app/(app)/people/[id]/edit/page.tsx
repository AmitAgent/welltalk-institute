import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { today } from "@/lib/today";
import { readPerson } from "@/modules/people";
import { EditPersonForm } from "./form";

export const metadata: Metadata = { title: "Edit person" };

export default async function EditPersonPage({
  params,
}: PageProps<"/people/[id]/edit">) {
  const access = await requireAccess();
  const person = await readPerson(access, (await params).id).catch(hideRefusal);
  return (
    <>
      <PageHeader title={person.name} after="Edit" />
      <PageBody>
        <EditPersonForm
          id={person.id}
          person={{
            name: person.name,
            email: person.email ?? "",
            roles: person.roles,
            phone: person.student?.phone ?? "",
            dateOfBirth: person.student?.dateOfBirth ?? "",
            guardianName: person.student?.guardianName ?? "",
            guardianPhone: person.student?.guardianPhone ?? "",
          }}
          today={today()}
        />
      </PageBody>
    </>
  );
}

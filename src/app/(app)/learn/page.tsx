import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { momentText } from "@/lib/today";
import { listMaterial } from "@/modules/resources/student";
import { count } from "../batches/text";

export const metadata: Metadata = { title: "Material" };

export default async function LearnPage() {
  const access = await requireAccess("resources.read_published");
  const material = await listMaterial(access);
  return (
    <>
      <PageHeader
        title={
          material.length === 0
            ? "No material yet"
            : count(material.length, "lesson")
        }
        before="Material from your teachers"
      />
      <PageBody>
        {material.length === 0 ? (
          <EmptyState title="Nothing to read yet">
            It appears here when your teacher publishes it for your batch.
          </EmptyState>
        ) : (
          <RowList>
            {material.map((one) => (
              <PersonRow
                key={one.id}
                name={one.title}
                href={`/learn/${one.id}`}
                detail={`${[one.batchName, one.level].filter(Boolean).join(", ")}. By ${one.by}, ${momentText(one.publishedAt)}.`}
              />
            ))}
          </RowList>
        )}
      </PageBody>
    </>
  );
}

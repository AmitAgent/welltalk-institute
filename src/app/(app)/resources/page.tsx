import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { momentText } from "@/lib/today";
import { listTaughtBatches } from "@/modules/batches";
import { listResources, type ResourceSummary } from "@/modules/resources";

export const metadata: Metadata = { title: "Material" };

const Rows = ({ resources }: { resources: ResourceSummary[] }) => (
  <RowList>
    {resources.map((one) => (
      <PersonRow
        key={one.id}
        name={one.title}
        href={`/resources/${one.id}`}
        detail={`${[one.batchName, one.level].filter(Boolean).join(", ")}. ${momentText(one.createdAt)}.`}
        end={
          one.publishedVersion ? (
            <Badge tone="approved">Published</Badge>
          ) : (
            !one.archived && <Badge tone="draft">Not published</Badge>
          )
        }
      />
    ))}
  </RowList>
);

export default async function ResourcesPage() {
  const access = await requireAccess("resources.manage");
  const resources = await listResources(access);
  const batches = await listTaughtBatches(access);
  const open = resources.filter((one) => !one.archived);
  const archived = resources.filter((one) => one.archived);
  const published = open.filter((one) => one.publishedVersion).length;
  return (
    <>
      <PageHeader
        title={
          open.length === 0
            ? "No lesson material yet"
            : `${published} of ${open.length} published`
        }
        before="Lesson material"
        action={
          batches.length > 0 && (
            <ButtonLink wide variant="secondary" href="/resources/new">
              New material
            </ButtonLink>
          )
        }
      />
      <PageBody>
        {batches.length === 0 && (
          <EmptyState title="You have no batches">
            Material belongs to a batch. You can add some when the Director adds
            you to one.
          </EmptyState>
        )}
        {batches.length > 0 && open.length === 0 && (
          <EmptyState title="Start with one lesson">
            Describe it in your own words or upload a PDF. Students see nothing
            until you publish it.
          </EmptyState>
        )}
        {open.length > 0 && (
          <Section title="Your batches">
            <Rows resources={open} />
          </Section>
        )}
        {archived.length > 0 && (
          <Section title="Archived">
            <Rows resources={archived} />
          </Section>
        )}
      </PageBody>
    </>
  );
}

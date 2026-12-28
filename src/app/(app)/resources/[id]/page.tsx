import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { Badge } from "@/components/ui/badge";
import { momentText } from "@/lib/today";
import { readResource, stateOf, type Source } from "@/modules/resources";
import { materialAiState } from "@/modules/resources/ai-draft";
import { count } from "../../batches/text";
import {
  ApproveButton,
  ArchiveButton,
  DescriptionForm,
  DetailsForm,
  DiscardButton,
  NewVersionButton,
  PdfUpload,
  PublishForm,
  UnpublishButton,
} from "../forms";
import { AddSection, DraftSection, SectionView } from "./sections";

export const metadata: Metadata = { title: "Material" };

/** A plain link, because it opens a file and not a page. */
const FileLink = ({ href, children }: { href: string; children: string }) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer"
    className="link inline-flex min-h-tap items-center font-semibold"
  >
    {children}
  </a>
);

/** What was read from the PDF, said plainly, also when it was nothing. */
function pdfText({ pages }: Source) {
  const empty = pages.flatMap((page, i) => (page ? [] : [i + 1]));
  if (empty.length === pages.length)
    return "This PDF is a scan: it holds pictures and no text. WellTalk cannot read it. You can still share it and write the material by hand.";
  if (empty.length > 0)
    return `${count(pages.length, "page")}. No text on ${empty.length === 1 ? "page" : "pages"} ${empty.join(", ")}: probably pictures.`;
  return `${count(pages.length, "page")}, all with text.`;
}

export default async function ResourcePage({
  params,
}: PageProps<"/resources/[id]">) {
  const access = await requireAccess();
  const resource = await readResource(access, (await params).id).catch(
    hideRefusal,
  );
  const { id, sources, versions, published } = resource;
  const draft = versions.find((one) => one.status === "draft");
  const approved = versions.findLast((one) => one.status === "approved");
  const description = sources.findLast((s) => s.kind === "description");
  const pdf = sources.findLast((s) => s.kind === "pdf");
  const names = Object.fromEntries(sources.map((s) => [s.id, s.kind]));
  const ai = await materialAiState(access, id);
  const withText = [pdf, description].filter(
    (source) => source?.pages.some(Boolean) === true,
  ) as Source[];
  const aiSources =
    ai === "ready"
      ? withText.map((source) => ({
          id: source.id,
          kind: source.kind,
          name: source.fileName ?? "Your description",
          pages: source.pages.length,
        }))
      : [];
  const aiText = {
    off: null,
    over_budget:
      "This month's AI budget is used up. You can write every section by hand.",
    ready:
      withText.length === 0
        ? "AI can draft a section once you describe the lesson or upload a PDF with text."
        : null,
  }[ai];
  const isNew = approved && approved.id !== published?.versionId;
  return (
    <>
      <PageHeader
        title={resource.title}
        before={[resource.batchName, resource.level].filter(Boolean).join(", ")}
        after={
          resource.archived
            ? "Archived"
            : published
              ? `Students see version ${published.version}, since ${momentText(published.publishedAt)}`
              : "Students cannot see it"
        }
      />
      <PageBody>
        {!resource.archived && (
          <Section title="The lesson it comes from">
            {description && (
              <p className="max-w-[40rem] whitespace-pre-wrap [overflow-wrap:anywhere]">
                {description.pages[0]}
              </p>
            )}
            {pdf && (
              <div>
                <FileLink href={`/files/${pdf.id}/open`}>
                  {pdf.fileName!}
                </FileLink>
                <p>{pdfText(pdf)}</p>
                <p className="text-14 text-ink-muted">
                  Added by {pdf.addedBy}, {momentText(pdf.createdAt)}
                </p>
              </div>
            )}
            <DescriptionForm
              key={description?.id}
              id={id}
              text={description?.pages[0] ?? ""}
            />
            <PdfUpload id={id} again={!!pdf} />
          </Section>
        )}
        {!resource.archived && (draft || !approved) && (
          <Section
            title={
              draft && approved
                ? `Version ${draft.version}, not approved`
                : "The material"
            }
          >
            {draft?.sections.map((section) => (
              <DraftSection
                key={`${section.key}:${section.rev}`}
                id={id}
                section={section}
                sources={names}
                aiSources={aiSources}
              />
            ))}
            <AddSection
              key={draft?.sections.length ?? 0}
              id={id}
              aiSources={aiSources}
              aiText={aiText}
            />
            {draft && (
              <div className="flex flex-col gap-12 tablet:flex-row tablet:items-start">
                <div>
                  <ApproveButton id={id} seen={stateOf(draft.sections)} />
                </div>
                <div>
                  <DiscardButton id={id} />
                </div>
              </div>
            )}
          </Section>
        )}
        {approved && (
          <Section
            title={`Version ${approved.version}, approved`}
            end={
              published && !isNew && <Badge tone="approved">Published</Badge>
            }
          >
            {approved.sections.map((section) => (
              <article
                key={section.key}
                className="flex flex-col gap-12 rounded-panel drawn-line border-indigo bg-surface p-16"
              >
                <SectionView section={section} sources={names} />
              </article>
            ))}
            {!resource.archived && (
              <div className="flex flex-col gap-12">
                {(isNew || !published) && (
                  <PublishForm
                    id={id}
                    batchName={resource.batchName}
                    fileName={pdf?.fileName ?? null}
                    text={published ? "Publish the new version" : "Publish"}
                  />
                )}
                {!draft && <NewVersionButton id={id} />}
                {published && <UnpublishButton id={id} />}
              </div>
            )}
          </Section>
        )}
        {(approved || draft) && (
          <Section title="Print or send">
            <p>
              <FileLink href={`/resources/${id}/pdf`}>Open as a PDF</FileLink>
            </p>
          </Section>
        )}
        {versions.length > 0 && (
          <Section title="Every version">
            <ol className="divide-y divide-line border-y border-line">
              {versions.toReversed().map((version) => (
                <li
                  key={version.id}
                  className="flex min-h-tap items-center justify-between gap-16 py-12"
                >
                  <div>
                    <strong>Version {version.version}</strong>
                    <p className="text-ink-muted">
                      By {version.writtenBy}, {momentText(version.createdAt)}
                    </p>
                  </div>
                  <Badge
                    tone={version.status === "approved" ? "approved" : "draft"}
                  >
                    {version.id === published?.versionId
                      ? "Published"
                      : {
                          draft: "Draft",
                          approved: "Approved",
                          discarded: "Discarded",
                        }[version.status]}
                  </Badge>
                </li>
              ))}
            </ol>
          </Section>
        )}
        {!resource.archived && (
          <Section title="Title and level">
            <DetailsForm
              id={id}
              title={resource.title}
              level={resource.level ?? ""}
            />
          </Section>
        )}
        <Section title={resource.archived ? "Restore" : "Put away"}>
          <ArchiveButton id={id} archived={resource.archived} />
        </Section>
      </PageBody>
    </>
  );
}

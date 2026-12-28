import type { Metadata } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { PageBody, PageHeader, Section } from "@/components/shell/app-shell";
import { momentText } from "@/lib/today";
import { readMaterial } from "@/modules/resources/student";
import { aboutLines } from "../../resources/text";

export const metadata: Metadata = { title: "Material" };

const FILE =
  "link inline-flex min-h-tap items-center font-semibold [overflow-wrap:anywhere]";

export default async function MaterialPage({
  params,
}: PageProps<"/learn/[id]">) {
  const access = await requireAccess();
  const material = await readMaterial(access, (await params).id).catch(
    hideRefusal,
  );
  const [place, ...about] = aboutLines({
    ...material,
    date: momentText(material.publishedAt),
  });
  return (
    <>
      <PageHeader title={material.title} before={place} />
      <PageBody>
        {material.sections.map((section, i) => (
          <Section key={i} title={section.title}>
            <ol className="flex max-w-[40rem] list-decimal flex-col gap-16 pl-24 [overflow-wrap:anywhere]">
              {section.items.map((item, j) => (
                <li key={j}>
                  <p className="whitespace-pre-wrap">{item.text}</p>
                  {item.more && (
                    <p className="whitespace-pre-wrap text-ink-muted">
                      {item.more}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </Section>
        ))}
        <Section title="Keep it">
          <ul>
            <li>
              <a
                className={FILE}
                href={`/learn/${material.id}/pdf`}
                target="_blank"
                rel="noreferrer"
              >
                Open this material as a PDF
              </a>
            </li>
            {material.fileId && (
              <li>
                <a
                  className={FILE}
                  href={`/files/${material.fileId}/open`}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open {material.source}
                </a>
              </li>
            )}
          </ul>
          {about.map((line) => (
            <p key={line} className="text-ink-muted">
              {line}
            </p>
          ))}
        </Section>
      </PageBody>
    </>
  );
}

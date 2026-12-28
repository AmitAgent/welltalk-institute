import { notFound } from "next/navigation";
import { hideRefusal, requireAccess } from "@/app/access";
import { pdfResponse } from "@/lib/pdf-response";
import { momentText } from "@/lib/today";
import { readResource } from "@/modules/resources";
import { materialPdf } from "@/modules/resources/export";
import { aboutLines, isAiHelped } from "../../text";

/** For the teacher: the newest approved version, or the draft while there is no approved one. */
export async function GET(
  _: Request,
  { params }: RouteContext<"/resources/[id]/pdf">,
) {
  const access = await requireAccess();
  const resource = await readResource(access, (await params).id).catch(
    hideRefusal,
  );
  const version =
    resource.versions.findLast((one) => one.status === "approved") ??
    resource.versions.findLast((one) => one.status === "draft");
  if (!version) notFound();
  return pdfResponse(
    await materialPdf({
      title: resource.title,
      about: [
        ...(version.status === "draft" ? ["Draft, not approved"] : []),
        ...aboutLines({
          ...resource,
          by: version.writtenBy,
          version: version.version,
          date: momentText(version.decidedAt ?? version.createdAt),
          source:
            resource.sources.findLast((s) => s.kind === "pdf")?.fileName ??
            null,
          aiHelped: isAiHelped(version.sections),
        }),
      ],
      sections: version.sections,
    }),
    `${resource.title}.pdf`,
  );
}

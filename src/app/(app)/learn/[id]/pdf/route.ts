import { hideRefusal, requireAccess } from "@/app/access";
import { pdfResponse } from "@/lib/pdf-response";
import { momentText } from "@/lib/today";
import { materialPdf } from "@/modules/resources/export";
import { readMaterial } from "@/modules/resources/student";
import { aboutLines } from "../../../resources/text";

export async function GET(
  _: Request,
  { params }: RouteContext<"/learn/[id]/pdf">,
) {
  const access = await requireAccess();
  const material = await readMaterial(access, (await params).id).catch(
    hideRefusal,
  );
  return pdfResponse(
    await materialPdf({
      ...material,
      about: aboutLines({
        ...material,
        date: momentText(material.publishedAt),
      }),
    }),
    `${material.title}.pdf`,
  );
}

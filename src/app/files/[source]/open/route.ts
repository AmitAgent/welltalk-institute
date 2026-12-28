import { redirect } from "next/navigation";
import type { Route } from "next";
import { hideRefusal, requireAccess } from "@/app/access";
import { fileLink } from "@/modules/files/links";
import { checkFile } from "@/modules/resources/student";

/** The address on a page. It checks the person and sends them to one that works for a few minutes only. */
export async function GET(
  _: Request,
  { params }: RouteContext<"/files/[source]/open">,
) {
  const access = await requireAccess();
  const { source } = await params;
  await checkFile(access, source).catch(hideRefusal);
  redirect(fileLink(access, source) as Route);
}

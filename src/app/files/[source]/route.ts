import { notFound } from "next/navigation";
import type { NextRequest } from "next/server";
import { hideRefusal, requireAccess } from "@/app/access";
import { pdfResponse } from "@/lib/pdf-response";
import { isFileLink } from "@/modules/files/links";
import { readFileOf } from "@/modules/resources/student";

/** Needs all three: the signed address, the same person signed in, and the right to this file now. */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/files/[source]">,
) {
  const access = await requireAccess();
  const { source } = await params;
  if (!isFileLink(access, source, request.nextUrl.searchParams)) notFound();
  const { name, bytes } = await readFileOf(access, source).catch(hideRefusal);
  return pdfResponse(bytes, name);
}

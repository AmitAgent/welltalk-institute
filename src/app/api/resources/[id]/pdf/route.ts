import type { NextRequest } from "next/server";
import { InputError } from "@/lib/input-error";
import { getEnv } from "@/lib/env";
import { AccessError } from "@/modules/access";
import { getAccess } from "@/modules/access/current";
import { PDF_MAX_BYTES } from "@/modules/files/pdf-text";
import { addPdf } from "@/modules/resources";

const TOO_LARGE = "This file is larger than 10 MB. Choose a smaller one.";
const answer = (status: number, body: object) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

/** Stops reading as soon as it is too long, whatever length the browser announced. */
async function readBody(request: NextRequest) {
  if (Number(request.headers.get("content-length")) > PDF_MAX_BYTES)
    return null;
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > PDF_MAX_BYTES) {
      await reader.cancel();
      return null;
    }
    parts.push(value);
  }
  return new Uint8Array(Buffer.concat(parts));
}

/** A file is too long for a server action, so it has its own address with the same checks. */
export async function POST(
  request: NextRequest,
  { params }: RouteContext<"/api/resources/[id]/pdf">,
) {
  // Another website cannot send a file in the name of someone who is signed in here.
  if (request.headers.get("origin") !== new URL(getEnv().APP_URL).origin)
    return answer(403, { error: "Open WellTalk again and try once more." });
  const access = await getAccess();
  if (!access || access.needsTwoFactor)
    return answer(401, { error: "You are signed out. Sign in and try again." });
  try {
    const bytes = await readBody(request);
    if (!bytes) return answer(413, { error: TOO_LARGE });
    let name = "";
    try {
      name = decodeURIComponent(request.headers.get("x-file-name") ?? "");
    } catch {
      // It gets a plain name.
    }
    return answer(
      200,
      await addPdf(access, (await params).id, { name, bytes }),
    );
  } catch (error) {
    if (error instanceof InputError)
      return answer(400, { error: error.message });
    if (error instanceof AccessError)
      return answer(404, { error: "This material cannot be found any more." });
    throw error;
  }
}

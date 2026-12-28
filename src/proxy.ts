import { NextResponse, type NextRequest } from "next/server";
import { getEnv } from "@/lib/env";
import { contentSecurityPolicy, fixedHeaders } from "@/lib/security-headers";

/** Security headers only. Who may see what is decided in the services, never here. */
export function proxy(request: NextRequest) {
  const how = {
    development: process.env.NODE_ENV === "development",
    https: getEnv().APP_URL.startsWith("https:"),
  };
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const policy = contentSecurityPolicy(nonce, how);
  const headers = new Headers(request.headers);
  // Next.js reads the nonce from here and puts it on its own scripts. A visitor's own header is overwritten.
  headers.set("Content-Security-Policy", policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  for (const [name, value] of Object.entries(fixedHeaders(how)))
    response.headers.set(name, value);
  return response;
}

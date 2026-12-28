import type { Instrumentation } from "next";

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { checkStartup } = await import("./modules/system/startup");
  await checkStartup();
}

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  const { logError } = await import("./lib/log");
  // routePath is the pattern, such as /students/[id]; the real path could identify a person.
  logError("request_failed", error, {
    route: context.routePath,
    method: request.method,
    digest: (error as { digest?: string }).digest,
  });
};

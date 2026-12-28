/** Only these fields can be logged, so personal data has no way in by accident. */
export type LogContext = {
  requestId?: string;
  tenantId?: string;
  route?: string;
  method?: string;
  digest?: string;
};

const text = (value: unknown) =>
  typeof value === "string" ? value : undefined;

/**
 * One JSON line. The error's message is left out on purpose: PostgreSQL and validation messages can quote a
 * person's name or email. The name, code, constraint and stack locations are enough to find the fault.
 */
export function describeError(error: unknown): Record<string, unknown> {
  if (!(error instanceof Error)) return { name: "NonError" };
  const details = error as Error & Record<string, unknown>;
  return {
    name: error.name,
    code: text(details.code),
    table: text(details.table),
    constraint: text(details.constraint),
    at: error.stack
      ?.split("\n")
      .filter((line) => /^\s+at /.test(line))
      .slice(0, 8)
      .map((line) => line.trim()),
    // Drizzle wraps the driver's error, which holds the useful code.
    cause: error.cause ? describeError(error.cause) : undefined,
  };
}

export function logError(
  event: string,
  error: unknown,
  { requestId, tenantId, route, method, digest }: LogContext = {},
) {
  console.error(
    JSON.stringify({
      level: "error",
      time: new Date().toISOString(),
      event,
      requestId,
      tenantId,
      route,
      method,
      digest,
      error: describeError(error),
    }),
  );
}

/**
 * What the browser may load. Scripts run only with the nonce of this one answer, so text that somehow reached a page as
 * HTML could not run. `style-src-attr` allows the width of a progress bar and nothing that can run or load anything.
 */
export function contentSecurityPolicy(
  nonce: string,
  { development, https }: { development: boolean; https: boolean },
) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    // The development server adds styles without a nonce.
    `style-src 'self' ${development ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    // The local component page shows the shells in frames.
    `frame-ancestors ${development ? "'self'" : "'none'"}`,
    ...(https ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
}

/** For everything the app answers. */
export function fixedHeaders({
  development,
  https,
}: {
  development: boolean;
  https: boolean;
}): Record<string, string> {
  return {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": development ? "SAMEORIGIN" : "DENY",
    "Referrer-Policy": "same-origin",
    "Cross-Origin-Opener-Policy": "same-origin",
    // Nothing in WellTalk uses these yet. Recording practice will need the microphone (decisions D3 and D5).
    "Permissions-Policy":
      "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    // Half a year. A browser that has seen it never asks over plain HTTP again.
    ...(https && { "Strict-Transport-Security": "max-age=15768000" }),
  };
}

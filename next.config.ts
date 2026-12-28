import type { NextConfig } from "next";

/** The longest request the app reads. A list of students or a long text fits; the upload of a PDF has its own limit. */
const MOST = "1mb";
/** src/app/api/resources stops reading a PDF at 10 MB itself. */
const MOST_FILE = "11mb";

const config: NextConfig = {
  // Only for the container (Dockerfile): one folder with everything the server needs.
  output: process.env.STANDALONE === "1" ? "standalone" : undefined,
  // Read from their folder when they are needed, so the build must not pack them.
  serverExternalPackages: ["pdfkit", "pdfjs-dist"],
  outputFileTracingIncludes: {
    "/**": [
      "./src/assets/fonts/*",
      "./node_modules/pdfjs-dist/legacy/build/pdf.mjs",
      "./node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
    ],
  },
  // Only draws pictures of pages, which we never do, and is 30 MB.
  outputFileTracingExcludes: { "/**": ["./node_modules/@napi-rs/**"] },
  poweredByHeader: false,
  // Links and menus are checked against the pages that exist.
  typedRoutes: true,
  // Its floating button would sit on top of the phone's bottom bar.
  devIndicators: false,
  // CLAUDE.md holds this project's rules. Without these, `next dev` writes its own AGENTS.md beside it.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    serverActions: { bodySizeLimit: MOST },
    proxyClientMaxBodySize: MOST_FILE,
  },
};

export default config;

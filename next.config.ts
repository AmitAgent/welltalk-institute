import type { NextConfig } from "next";

/** The longest request the app reads. A list of students or a long text fits; the upload of a PDF has its own limit. */
const MOST = "1mb";

const config: NextConfig = {
  // Only for the container (Dockerfile): one folder with everything the server needs.
  output: process.env.STANDALONE === "1" ? "standalone" : undefined,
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
    proxyClientMaxBodySize: MOST,
  },
};

export default config;

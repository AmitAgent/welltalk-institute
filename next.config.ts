import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // Links and menus are checked against the pages that exist.
  typedRoutes: true,
  // Its floating button would sit on top of the phone's bottom bar.
  devIndicators: false,
  // CLAUDE.md holds this project's rules. Without these, `next dev` writes its own AGENTS.md beside it.
  agentRules: false,
  experimental: { agentUpgrade: false },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          {
            key: "X-Frame-Options",
            // The local component page shows the shells in frames.
            value:
              process.env.NODE_ENV === "development" ? "SAMEORIGIN" : "DENY",
          },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default config;

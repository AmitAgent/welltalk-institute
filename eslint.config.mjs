import { defineConfig, globalIgnores } from "eslint/config";
import next from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

export default defineConfig([
  globalIgnores([".next/**", "next-env.d.ts", "docs/**", "test-results/**"]),
  ...next,
  ...nextTypescript,
  prettier,
  {
    // Pages and routes call a service. They never reach the database.
    files: ["src/app/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/db", "@/db/*", "**/db/*", "drizzle-orm*", "pg"],
              message: "Call a service in src/modules instead.",
            },
          ],
        },
      ],
    },
  },
]);

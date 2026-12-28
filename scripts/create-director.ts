import { createFirstDirector } from "@/modules/identity/director-scripts";
import { runDirectorScript } from "./lib/director";

await runDirectorScript(
  'npm run director:create -- --name "Full name" --email name@example.com --institute "Institute name"',
  {
    name: { type: "string" },
    email: { type: "string" },
    institute: { type: "string" },
  },
  async (database, tenantId, { name, email, institute }) => {
    if (!name || !email) return null;
    const { url } = await createFirstDirector(database, tenantId, {
      name: String(name),
      email: String(email),
      instituteName: institute ? String(institute) : undefined,
    });
    return `Open this link to choose a password. It works once, for 7 days:\n\n${url}\n\nLost it? Run the same command again for a new one.`;
  },
);

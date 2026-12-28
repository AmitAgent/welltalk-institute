import { recoverDirector } from "@/modules/identity/director-scripts";
import { runDirectorScript } from "./lib/director";

await runDirectorScript(
  "npm run director:recover -- --email name@example.com --two-factor --password   (one or both)",
  {
    email: { type: "string" },
    "two-factor": { type: "boolean" },
    password: { type: "boolean" },
  },
  async (database, tenantId, options) => {
    const twoFactor = options["two-factor"] === true;
    const password = options.password === true;
    if (!options.email || !(twoFactor || password)) return null;
    const link = await recoverDirector(database, tenantId, {
      email: String(options.email),
      twoFactor,
      password,
    });
    return [
      "This Director is signed out everywhere, and the change is in the audit log.",
      twoFactor &&
        "Two-factor is off. They must set it up again after signing in.",
      link &&
        `Open this link to choose a new password. It works once, for 1 day:\n\n${link.url}`,
    ]
      .filter(Boolean)
      .join("\n");
  },
);

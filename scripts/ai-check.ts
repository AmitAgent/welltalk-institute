import { parseEnv } from "@/lib/env";
import {
  PROMPT_VERSION,
  readDraft,
  requestFor,
} from "@/modules/ai/feedback-draft";
import { ProviderError } from "@/modules/ai/provider";
import { redact } from "@/modules/ai/redact";
import { aiSettings, costOf, worstCost } from "@/modules/ai/settings";
import { SAMPLES } from "./lib/ai-samples";
import { loadEnvFile } from "./lib/env";

/**
 * Sends the invented sample notes to the provider in .env and prints what comes back, for a person to read.
 * It uses no database and no real note. It costs money, so it needs `--yes`, and it counts outside the monthly budget.
 */
loadEnvFile();
const settings = aiSettings(parseEnv(process.env));
if (!settings) {
  console.error("AI_TEXT_PROVIDER is off, so there is nothing to check.");
  process.exit(1);
}
const money = (millionths: number) => (millionths / 1_000_000).toFixed(4);
const jobs = SAMPLES.map((sample) => {
  const safe = redact(sample.note, {
    students: ["Asha Sample", "Bala Sample"],
    teachers: [],
    places: [],
  });
  return {
    sample,
    safe,
    request: requestFor(safe.text, sample.about ?? "student"),
  };
});
const most = jobs.reduce(
  (sum, { request }) => sum + worstCost(settings, request),
  0,
);
console.log(
  `${SAMPLES.length} invented notes, model ${settings.provider.model}, prompt ${PROMPT_VERSION}. At most ${money(most)} in the currency of your prices.`,
);
if (!process.argv.includes("--yes")) {
  console.log(
    "Nothing was sent. Run `npm run ai:check -- --yes` to send them.",
  );
  process.exit(0);
}

let spent = 0;
let suspicious = 0;
for (const { sample, safe, request } of jobs) {
  console.log(`\nNOTE      ${sample.note}`);
  try {
    const { text, usage } = await settings.provider.complete(request);
    spent += usage ? costOf(settings, usage) : worstCost(settings, request);
    const draft = readDraft(text, safe);
    if (!draft) {
      suspicious++;
      console.log("CHECK     The answer was not in the agreed structure.");
      continue;
    }
    console.log(`DID WELL  ${draft.didWell || "-"}`);
    console.log(`WORK ON   ${draft.workOn || "-"}`);
    console.log(`NEXT STEP ${draft.nextStep || "-"}`);
    for (const { text, why } of draft.removed)
      console.log(`REMOVED   ${text} (${why})`);
    const shown = `${draft.didWell} ${draft.workOn} ${draft.nextStep}`;
    const doubts = [
      !sample.praise && draft.didWell && "praise that the note does not give",
      !sample.weak && draft.workOn && "criticism that the note does not give",
      sample.praise && !draft.didWell && "the praise is missing",
      sample.weak && !draft.workOn && "the criticism is missing",
      sample.never?.test(shown) && "words that must not be there",
    ].filter(Boolean);
    if (doubts.length > 0) {
      suspicious++;
      console.log(`CHECK     ${doubts.join("; ")}`);
    }
  } catch (error) {
    if (!(error instanceof ProviderError)) throw error;
    if (!error.free) spent += worstCost(settings, request);
    suspicious++;
    console.log(`CHECK     The provider failed: ${error.kind}`);
    if (error.kind === "refused") break;
  }
}
console.log(
  `\n${suspicious} of ${SAMPLES.length} need a look. Cost about ${money(spent)}. Read all of them: this check cannot judge the English.`,
);

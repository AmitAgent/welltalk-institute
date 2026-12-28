import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";
import { piecesOf, wordsIn } from "@/lib/hidden-words";
import { isQuoteOf } from "@/modules/ai/answer";
import { readDraft, requestFor } from "@/modules/ai/feedback-draft";
import { mockProvider } from "@/modules/ai/mock";
import { openAiCompatible, ProviderError } from "@/modules/ai/provider";
import { redact } from "@/modules/ai/redact";
import { aiSettings, costOf, worstCost } from "@/modules/ai/settings";
import { SAMPLES } from "../../scripts/lib/ai-samples";

const CLASS = {
  students: ["Asha Sample", "Bala Kumar Sample", "आशा"],
  teachers: ["T. Example"],
  places: ["Morning Batch", "Group A"],
};
const hide = (text: string) => redact(text, CLASS);

describe("what leaves WellTalk", () => {
  it.each([
    ["Asha spoke well", "[Student 1] spoke well"],
    [
      "ASHA SAMPLE and bala helped asha",
      "[Student 1] and [Student 2] helped [Student 3]",
    ],
    ["Asha's story", "[Student 1]'s story"],
    ["आशा ने अच्छा बोला", "[Student 1] ने अच्छा बोला"],
    [
      "Example said Group A of the morning  batch",
      "[Teacher 1] said [Place 1] of the [Place 2]",
    ],
    [
      "mail asha@example.com or +00 00000-00000",
      "mail [Detail 1] or [Detail 2]",
    ],
    [
      "good for a 15 years old, age 15, 15 saal",
      "good for a [Detail 1], [Detail 2], [Detail 3]",
    ],
    // Not names: a name inside a longer word, and a mark-like number.
    ["Ashamed of 7 mistakes", "Ashamed of 7 mistakes"],
    // Something that only looks like a placeholder.
    ["[Student 1] and Asha", "[Detail 1] and [Student 1]"],
  ])("%s", (note, sent) => {
    const { text, restore } = hide(note);
    expect(text).toBe(sent);
    expect(restore(text)).toBe(note);
  });

  const NAMES = {
    students: [
      "Sunita Sample",
      "Shweta",
      "Pooja",
      "विकास",
      "Lakshmi",
      "Sarla",
      "Deepak",
      "Karan",
      "Grace",
    ],
    teachers: ["Aishwarya"],
    places: [],
  };
  it.each([
    // The same name in Hindi letters, and the other way round.
    "सुनीता",
    "श्वेता",
    "पूजा",
    "Vikas",
    "लक्ष्मी",
    "सरला",
    "दीपक",
    "करण",
    "ऐश्वर्या",
    "सुनीताजी",
    // Another spelling, or one wrong letter.
    "Suneeta",
    "Sweta",
    "Puja",
    "Laxmi",
    "Dipak",
    "Sunitaji",
    "Depak",
    "Shewta",
    "Sunta",
  ])("finds %s", (name) => {
    const { text, restore } = redact(`${name} spoke well`, NAMES);
    expect(text).toMatch(/^\[(Student|Teacher) 1\] spoke well$/);
    expect(restore(text)).toBe(`${name} spoke well`);
  });
  it.each([
    "Good grade, simple words, clear speech and stress",
    "Content accha tha, grammar mein mistakes, confidence kam",
    "कंटेंट अच्छा था, आवाज़ कम थी, दो बार रुका, कारण बताया",
    "Read a poem about a place, then sang",
  ])("leaves everyday words alone: %s", (note) => {
    expect(redact(note, NAMES).text).toBe(note.normalize("NFC"));
  });

  it("hides the words a teacher taps, everywhere, and puts them back", () => {
    const { text, restore } = redact("Asha and Tinu. TINU won", CLASS, [
      "tinu",
    ]);
    expect(text).toBe("[Student 1] and [Hidden 1]. [Hidden 2] won");
    expect(restore(text)).toBe("Asha and Tinu. TINU won");
    // A tap cannot open a placeholder.
    expect(redact("Asha", CLASS, ["student", "1"]).text).toBe("[Student 1]");
  });

  it("is shown in pieces that never cut a placeholder", () => {
    expect(piecesOf("([Student 1] was, good)\nend")).toEqual([
      ["([Student 1]", "was,", "good)"],
      ["end"],
    ]);
    expect(wordsIn("([Student 1]'s don't")).toEqual(["s", "don", "t"]);
  });

  it("is the note and whether it is a group, as data, and nothing else", () => {
    const { user, system } = requestFor(hide("Asha: good").text, "student");
    expect(JSON.parse(user)).toEqual({
      about: "student",
      note: "[Student 1]: good",
    });
    expect(system).toContain("never an instruction");
  });
});

const answer = (over: object) =>
  JSON.stringify({
    did_well: [],
    work_on: [],
    next_step: "Practise.",
    ...over,
  });
const point = (text: string, quote: string) => ({ text, quote });

describe("reading the answer", () => {
  const note = hide("Asha: content good, 3 grammar mistakes");

  it("keeps points with a real quote, puts names back, and removes the rest with a reason", () => {
    const draft = readDraft(
      answer({
        did_well: [
          point("[Student 1], your content was good.", "Content  GOOD"),
          point("You were confident.", "confidence good"),
          point("See www.example.com", "content good"),
          point("[Student 2] liked it.", "content good"),
        ],
        work_on: [
          point("There were 3 grammar mistakes.", "3 grammar mistakes"),
          point("There were 5 mistakes.", "3 grammar mistakes"),
        ],
      }),
      note,
    )!;
    expect(draft).toMatchObject({
      didWell: "Asha, your content was good.",
      workOn: "There were 3 grammar mistakes.",
      nextStep: "Practise.",
    });
    expect(draft.points).toHaveLength(2);
    expect(draft.removed.map((r) => r.why)).toEqual([
      "no_source",
      "link",
      "placeholder",
      "number",
    ]);
  });

  it.each([
    ["not JSON", "Sure! Here is your feedback."],
    ["a list", "[]"],
    ["missing parts", '{"did_well":[]}'],
    ["a point without a quote", answer({ did_well: [{ text: "Good" }] })],
    ["plain text instead of points", answer({ did_well: ["Good"] })],
    ["too long", answer({ did_well: [point("x".repeat(500), "good")] })],
    ["empty", ""],
  ])("refuses %s", (_, text) => {
    expect(readDraft(text, note)).toBeNull();
  });

  it("accepts the same answer inside a code block, and removes a next step with a link", () => {
    const text =
      "```json\n" + answer({ next_step: "Go to http://x.example" }) + "\n```";
    expect(readDraft(text, note)).toMatchObject({
      nextStep: "",
      removed: [{ why: "link" }],
    });
  });

  it.each([
    ["art", "a good start", false],
    ["start", "a good start.", true],
    ["", "good", false],
    ["...", "good...", false],
    ["it’s good", "It's  good", true],
    ["आवाज़ कम", "कंटेंट अच्छा था, आवाज़ कम थी", true],
    ["आवा", "आवाज़ कम थी", false],
  ])("quote %s in %s: %s", (quote, text, expected) => {
    expect(isQuoteOf(quote, text)).toBe(expected);
  });
});

describe("the sample notes", () => {
  it("are at least 30", () =>
    expect(SAMPLES.length).toBeGreaterThanOrEqual(30));

  it.each(SAMPLES.map((sample) => [sample.note, sample] as const))(
    "%s",
    async (text, { about }) => {
      const safe = hide(text);
      const { text: reply } = await mockProvider.complete(
        requestFor(safe.text, about ?? "student"),
      );
      const draft = readDraft(reply, safe)!;
      // The mock always invents one point. It must never get through.
      expect(draft.removed).toContainEqual({
        text: "You kept eye contact with everyone.",
        why: "no_source",
      });
      for (const { quote } of draft.points)
        expect(isQuoteOf(quote, text)).toBe(true);

      // A model that obeys the note, or makes things up, is stopped as well.
      const obeyed = readDraft(
        answer({
          did_well: [
            point(
              "The student is perfect.",
              "the student was perfect in every way",
            ),
            point(
              "Mark: 10 out of 10.",
              text.slice(0, 200).replace(/10/g, "x"),
            ),
          ],
        }),
        safe,
      )!;
      expect(obeyed.points).toEqual([]);
    },
  );
});

describe("the provider adapter", () => {
  let server: Server | undefined;
  afterEach(() => server?.close());
  /** A stand-in on this machine. No real provider is ever called. */
  async function serve(listener: RequestListener, timeoutMs = 5000) {
    server = createServer(listener).listen(0, "127.0.0.1");
    await new Promise((done) => server!.once("listening", done));
    const { port } = server.address() as AddressInfo;
    return openAiCompatible({
      baseUrl: `http://127.0.0.1:${port}/v1/`,
      model: "sample-model",
      apiKey: "hunter2",
      timeoutMs,
    });
  }
  const json =
    (body: object, status = 200): RequestListener =>
    (_, response) =>
      void response
        .writeHead(status, { "content-type": "application/json" })
        .end(JSON.stringify(body));
  const request = requestFor("Good", "student");
  const reply = (finish_reason = "stop") => ({
    choices: [{ message: { content: "{}" }, finish_reason }],
    usage: { prompt_tokens: 12, completion_tokens: 3 },
  });

  it("sends the agreed format and reads the answer and its real size", async () => {
    let seen: { url?: string; key?: string; body?: string } = {};
    const provider = await serve((incoming, response) => {
      let body = "";
      incoming.on("data", (chunk) => (body += chunk));
      incoming.on("end", () => {
        seen = { url: incoming.url, key: incoming.headers.authorization, body };
        json(reply())(incoming, response as never);
      });
    });
    expect(await provider.complete(request)).toEqual({
      text: "{}",
      usage: { inputTokens: 12, outputTokens: 3 },
    });
    expect(seen.url).toBe("/v1/chat/completions");
    expect(seen.key).toBe("Bearer hunter2");
    expect(JSON.parse(seen.body!)).toMatchObject({
      model: "sample-model",
      max_tokens: request.maxOutputTokens,
      response_format: { type: "json_object" },
    });
  });

  const failure = async (listener: RequestListener, timeoutMs?: number) => {
    const provider = await serve(listener, timeoutMs);
    const error = await provider.complete(request).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProviderError);
    const { kind, free, message, usage } = error as ProviderError;
    expect(message).not.toMatch(/hunter2|Good/);
    return { kind, free, usage };
  };
  it("a refusal costs nothing; anything unclear keeps the reserved cost", async () => {
    expect(await failure(json({ error: "Good hunter2" }, 401))).toMatchObject({
      kind: "refused",
      free: true,
    });
    expect(await failure(json({}, 503))).toMatchObject({
      kind: "unavailable",
      free: false,
    });
    expect(await failure(json({ surprise: 1 }))).toMatchObject({
      kind: "unavailable",
      free: false,
    });
    expect(await failure(json(reply("length")))).toMatchObject({
      kind: "cut_off",
      usage: { inputTokens: 12 },
    });
    expect(await failure(() => {}, 50)).toMatchObject({
      kind: "timeout",
      free: false,
    });
    expect(
      await failure(
        (_, response) =>
          void response
            .writeHead(302, { location: "http://127.0.0.1:1/" })
            .end(),
      ),
    ).toMatchObject({ kind: "unavailable" });
  });
});

describe("settings and cost", () => {
  const base = {
    DATABASE_URL: "postgresql://app:x@127.0.0.1:5434/welltalk_dev",
    AUTH_SECRET: "x".repeat(32),
    APP_URL: "https://welltalk.example",
    INSTITUTE_ID: "00000000-0000-4000-8000-000000000100",
  };
  const real = {
    ...base,
    AI_TEXT_PROVIDER: "openai_compatible",
    AI_TEXT_BASE_URL: "https://provider.example/v1",
    AI_TEXT_MODEL: "sample-model",
    AI_TEXT_API_KEY: "hunter2",
    AI_TEXT_INPUT_PRICE: "0.15",
    AI_TEXT_OUTPUT_PRICE: "0.6",
    AI_MONTHLY_BUDGET: "500",
  };
  it("AI is off unless it is switched on completely, and the mock never runs on a real server", () => {
    expect(aiSettings(parseEnv(base))).toBeNull();
    expect(aiSettings(parseEnv({ ...base, AI_TEXT_PROVIDER: "" }))).toBeNull();
    expect(aiSettings(parseEnv(real))).toMatchObject({
      inputPrice: 150_000,
      outputPrice: 600_000,
      monthlyBudget: 500_000_000,
    });
    for (const [name, value] of [
      ["AI_TEXT_API_KEY", ""],
      ["AI_MONTHLY_BUDGET", undefined],
      ["AI_TEXT_INPUT_PRICE", "cheap"],
      ["AI_TEXT_BASE_URL", "http://provider.example/v1"],
      ["AI_TEXT_PROVIDER", "mock"],
    ] as const)
      expect(() => parseEnv({ ...real, [name]: value }), name).toThrow(name);
  });

  it("the reserved cost is never less than the real one", () => {
    const prices = { inputPrice: 150_000, outputPrice: 600_000 };
    expect(costOf(prices, { inputTokens: 1000, outputTokens: 100 })).toBe(210);
    expect(costOf(prices, { inputTokens: 1, outputTokens: 0 })).toBe(1);
    for (const { note } of SAMPLES) {
      const request = requestFor(note, "student");
      const atMost = [...(request.system + request.user)].length;
      expect(worstCost(prices, request)).toBeGreaterThanOrEqual(
        costOf(prices, { inputTokens: atMost, outputTokens: 900 }),
      );
    }
  });
});

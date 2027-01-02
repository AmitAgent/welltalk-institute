import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { getDatabase } from "@/db";
import { aiUsage } from "@/db/schema";
import { hideWords } from "@/lib/hidden-words";
import { today } from "@/lib/today";
import type { Access } from "@/modules/access";
import { archiveActivity } from "@/modules/activities";
import { mockProvider } from "@/modules/ai/mock";
import {
  ProviderError,
  type TextAnswer,
  type TextProvider,
  type TextRequest,
} from "@/modules/ai/provider";
import type { AiSettings } from "@/modules/ai/settings";
import {
  aiState,
  draftWithAi,
  NOT_AVAILABLE,
  OVER_BUDGET,
  previewForAi,
} from "@/modules/evaluations/ai-draft";
import {
  approveAndShare,
  readEvaluation,
  rejectDraft,
  saveFeedbackDraft,
} from "@/modules/evaluations/feedback";
import { createClass, NOTE, WORDS, type Class } from "./class";
import { auditedActions, createInstitute } from "./world";

let group: Class;
let teacher: Access;
beforeAll(async () => {
  group = await createClass((await createInstitute()).tenantId);
  teacher = group.teacher;
});
afterAll(() => getDatabase().close());

const settingsFor = (
  provider: TextProvider,
  over: Partial<AiSettings> = {},
): AiSettings => ({
  provider,
  inputPrice: 1_000_000,
  outputPrice: 1_000_000,
  monthlyBudget: 1_000_000_000,
  under18: false,
  ...over,
});
const mock = settingsFor(mockProvider);
/** A model that does whatever the test says. */
const fake = (complete: (request: TextRequest) => Promise<TextAnswer>) =>
  settingsFor({ model: "fake", complete });
const reply = (over: object = {}): TextAnswer => ({
  text: JSON.stringify({
    did_well: [{ text: "Your content was good.", quote: "Content good" }],
    work_on: [],
    next_step: "Practise.",
    ...over,
  }),
  usage: { inputTokens: 100, outputTokens: 50 },
});
/** Looks at the text and agrees to it, as the page does. */
const askAi = async (
  who: Access,
  id: string,
  settings: AiSettings | null,
  hidden: string[] = [],
) => {
  const { text } = await previewForAi(who, id, settings);
  await draftWithAi(
    who,
    id,
    { text: hideWords(text, hidden).text, hidden },
    settings,
  );
};
const usageOf = (evaluationId: string, who = teacher) =>
  getDatabase().withTenant(who.tenantId, ({ tx }) =>
    tx
      .select()
      .from(aiUsage)
      .where(eq(aiUsage.evaluationId, evaluationId))
      .orderBy(aiUsage.createdAt),
  );
const newNote = async (text = NOTE, name = "Asha Sample") =>
  group.note(await group.start(), name, text);
const feedbackOf = async (id: string) =>
  (await readEvaluation(teacher, id)).feedback;

it("writes a draft from the note, with quotes and without the invented point", async () => {
  const id = await newNote();
  await askAi(teacher, id, mock);
  const { feedback, ai } = await readEvaluation(teacher, id);
  expect(feedback).toMatchObject([
    {
      version: 1,
      source: "ai",
      aiHelped: true,
      status: "draft",
      sharedAt: null,
    },
  ]);
  expect(ai.get(feedback[0]!.id)).toMatchObject({
    model: "mock",
    points: [
      { part: "did_well", quote: "Content good" },
      { part: "work_on", quote: "grammar mistakes" },
      { part: "work_on", quote: "expression needs improvement" },
    ],
    removed: [
      {
        text: "You kept eye contact with everyone.",
        why: "It is not in your note.",
      },
    ],
  });
  expect(await usageOf(id)).toMatchObject([
    { status: "done", model: "mock", promptVersion: "feedback-2" },
  ]);
  expect((await auditedActions(teacher.tenantId, id)).at(-1)).toBe(
    "feedback.ai_drafted",
  );
});

it("sends no name, batch, contact, age or id, and puts the names back", async () => {
  let sent = "";
  const id = await newNote(
    "Asha good in Morning Batch, helped bala. Teacher One agreed. asha@example.com, 15 years old",
  );
  await askAi(
    teacher,
    id,
    fake(async (request) => {
      sent = request.system + request.user;
      return reply({
        did_well: [
          { text: "You helped [Student 2].", quote: "helped [Student 2]" },
        ],
      });
    }),
  );
  expect(sent).toContain("[Student 1] good in [Place 1]");
  expect(sent).not.toMatch(
    /asha|bala|chitra|morning|example\.com|15|one agreed/i,
  );
  for (const secret of [id, teacher.tenantId, teacher.membershipId])
    expect(sent).not.toContain(secret);
  expect((await feedbackOf(id))[0]!.didWell).toBe("You helped bala.");
});

it("approved as it is, edited, or written from nothing: AI help is remembered exactly", async () => {
  const approve = async (
    words: object,
    base: (draftId: string) => string | null,
  ) => {
    const id = await newNote();
    await askAi(teacher, id, mock);
    const [draft] = await feedbackOf(id);
    const { didWell, workOn, nextStep } = draft!;
    await approveAndShare(teacher, id, {
      ...{ didWell, workOn, nextStep, ...words },
      reason: "",
      basedOn: base(draft!.id),
      seen: 1,
    });
    return (await feedbackOf(id)).map((v) => [v.source, v.aiHelped, v.status]);
  };
  expect(await approve({}, (id) => id)).toEqual([["ai", true, "approved"]]);
  expect(await approve({ workOn: "Verbs." }, (id) => id)).toEqual([
    ["ai", true, "replaced"],
    ["teacher", true, "approved"],
  ]);
  expect(await approve(WORDS, () => null)).toEqual([
    ["ai", true, "replaced"],
    ["teacher", false, "approved"],
  ]);
});

it("a rejected draft is kept and never shared, and another can be asked for", async () => {
  const id = await newNote();
  await askAi(teacher, id, mock);
  await rejectDraft(teacher, id, (await feedbackOf(id))[0]!.id);
  await askAi(teacher, id, mock);
  await askAi(teacher, id, mock);
  expect((await feedbackOf(id)).map((v) => [v.status, !!v.sharedAt])).toEqual([
    ["rejected", false],
    ["replaced", false],
    ["draft", false],
  ]);
});

describe("money", () => {
  it("the worst case is reserved before the request and replaced by the real cost after it", async () => {
    const id = await newNote();
    let during: Awaited<ReturnType<typeof usageOf>> = [];
    await askAi(
      teacher,
      id,
      fake(async () => {
        during = await usageOf(id);
        return reply();
      }),
    );
    expect(during).toMatchObject([{ status: "reserved", cost: null }]);
    const [after] = await usageOf(id);
    expect(after).toMatchObject({
      status: "done",
      cost: 150,
      inputTokens: 100,
      outputTokens: 50,
    });
    expect(after!.reservedCost).toBeGreaterThan(150);
  });

  it("nothing is sent when the worst case does not fit in what is left of the month", async () => {
    const complete = vi.fn(async () => reply());
    // Its own institute, so that only this test spends.
    const alone = await createClass((await createInstitute()).tenantId);
    const activityId = await alone.start();
    const id = await alone.note(activityId, "Asha Sample");
    const other = await alone.note(activityId, "Bala Sample");
    const small = settingsFor(
      { model: "fake", complete },
      { monthlyBudget: 1 },
    );
    expect(await aiState(alone.teacher, id, small)).toBe("ready");
    await expect(askAi(alone.teacher, id, small)).rejects.toThrow(OVER_BUDGET);
    expect(complete).not.toHaveBeenCalled();

    // Two at the same moment, with room for one: the second is refused.
    await askAi(alone.teacher, id, settingsFor({ model: "fake", complete }));
    const [first] = await usageOf(id, alone.teacher);
    const room = {
      ...small,
      monthlyBudget: Math.floor(first!.reservedCost * 1.5) + first!.cost!,
    };
    complete.mockClear();
    // The first answer comes only after the second request was decided on, so both really overlap.
    let decided = () => {};
    const second = new Promise<void>((done) => (decided = done));
    complete.mockImplementation(async () => {
      await second;
      return reply();
    });
    const results = await Promise.allSettled(
      [id, other].map((one) =>
        askAi(alone.teacher, one, room).catch((error: unknown) => {
          decided();
          throw error;
        }),
      ),
    );
    expect(results.map((r) => r.status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
    expect(complete).toHaveBeenCalledTimes(1);
    expect(
      await aiState(alone.teacher, id, { ...small, monthlyBudget: 300 }),
    ).toBe("over_budget");
  });

  it.each([
    ["timeout", false, null, "too long"],
    ["unavailable", false, null, "cannot be reached"],
    ["refused", true, 0, "refused the request"],
  ] as const)(
    "after %s the note is safe, the cost is honest and writing by hand works",
    async (kind, free, cost, message) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const id = await newNote();
      const failing = fake(async () => {
        throw new ProviderError(kind, free);
      });
      await expect(askAi(teacher, id, failing)).rejects.toThrow(message);
      expect(await usageOf(id)).toMatchObject([{ status: "failed", cost }]);
      const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
      expect(logged).toContain(kind);
      expect(logged).not.toMatch(/Content good|Asha/);
      vi.restoreAllMocks();
      await approveAndShare(teacher, id, {
        ...WORDS,
        reason: "",
        basedOn: null,
        seen: 0,
      });
      expect(await feedbackOf(id)).toMatchObject([
        { aiHelped: false, status: "approved" },
      ]);
    },
  );

  it("an answer that cannot be used is paid for but never stored", async () => {
    const id = await newNote();
    for (const [answer, message] of [
      [{ ...reply(), text: "Sure!" }, "could not be used"],
      [
        reply({ did_well: [{ text: "Great eyes.", quote: "eyes" }] }),
        "nothing",
      ],
    ] as const)
      await expect(
        askAi(
          teacher,
          id,
          fake(async () => answer),
        ),
      ).rejects.toThrow(message);
    expect((await usageOf(id)).map((u) => u.cost)).toEqual([150, 150]);
    expect(await feedbackOf(id)).toEqual([]);
  });
});

describe("a slow answer", () => {
  it("does not stop the teacher, whose own words win", async () => {
    const id = await newNote();
    const byHand = { ...WORDS, reason: "", basedOn: null, seen: 0 };
    await expect(
      askAi(
        teacher,
        id,
        fake(async () => {
          await approveAndShare(teacher, id, byHand);
          return reply();
        }),
      ),
    ).rejects.toThrow("left out");
    expect(await feedbackOf(id)).toMatchObject([
      { source: "teacher", status: "approved" },
    ]);
  });

  it("that arrives while they write does not block what they send", async () => {
    const id = await newNote();
    await askAi(teacher, id, mock);
    // Their page was opened before the draft came.
    const byHand = { ...WORDS, reason: "", basedOn: null, seen: 0 };
    await saveFeedbackDraft(teacher, id, byHand);
    expect(await feedbackOf(id)).toMatchObject([
      { version: 1, source: "ai", status: "replaced" },
      { version: 2, source: "teacher", aiHelped: false, status: "draft" },
    ]);
  });

  it("is not asked for twice at once, nor saved after the activity was archived", async () => {
    const activityId = await group.start();
    const id = await group.note(activityId, "Asha Sample");
    await expect(
      askAi(
        teacher,
        id,
        fake(async () => {
          await expect(askAi(teacher, id, mock)).rejects.toThrow(
            "already being written",
          );
          await archiveActivity(teacher, activityId, true);
          return reply();
        }),
      ),
    ).rejects.toThrow();
    expect(await feedbackOf(id)).toEqual([]);
    expect(await usageOf(id)).toMatchObject([{ status: "done", cost: 150 }]);
  });
});

it("is refused when AI is off, when the note has no words, and to everyone else", async () => {
  const complete = vi.fn(async () => reply());
  const settings = settingsFor({ model: "fake", complete });
  const id = await newNote();
  expect(await aiState(teacher, id, null)).toBe("off");
  await expect(askAi(teacher, id, null)).rejects.toThrow("switched off");
  const activityId = await group.start();
  const onlyMark = await group.note(activityId, "Asha Sample", "", 7);
  await expect(askAi(teacher, onlyMark, settings)).rejects.toThrow("no words");
  const confirmed = { text: NOTE, hidden: [] };
  await expect(draftWithAi(teacher, id, confirmed, null)).rejects.toThrow(
    "switched off",
  );
  for (const who of [
    group.director,
    group.students[0]!,
    await group.add(["teacher"], "Other"),
  ])
    for (const attempt of [
      () => draftWithAi(who, id, confirmed, settings),
      () => previewForAi(who, id, settings),
      () => aiState(who, id, settings),
    ])
      await expect(attempt()).rejects.toThrow(/not_found|forbidden/);
  expect(complete).not.toHaveBeenCalled();
});

describe("the text the teacher confirms", () => {
  it("is exactly what is sent, with the words they hid, and the answer gets them back", async () => {
    const id = await newNote(
      "Asah spoke about cricket. Sunny helped. Cricket!",
    );
    let sent = "";
    const settings = fake(async ({ user }) => {
      sent = (JSON.parse(user) as { note: string }).note;
      return reply({
        did_well: [
          { text: "You spoke about [Hidden 2].", quote: "about [Hidden 2]" },
        ],
      });
    });
    const { text } = await previewForAi(teacher, id, settings);
    expect(text).toBe("Asah spoke about cricket. Sunny helped. Cricket!");
    expect(await usageOf(id)).toEqual([]);
    const shown = hideWords(text, ["asah", "cricket", "sunny"]).text;
    expect(shown).toBe(
      "[Hidden 1] spoke about [Hidden 2]. [Hidden 3] helped. [Hidden 4]!",
    );
    await askAi(teacher, id, settings, ["asah", "cricket", "sunny"]);
    expect(sent).toBe(shown);
    expect((await feedbackOf(id))[0]!.didWell).toBe("You spoke about cricket.");
  });

  it("must still be true: other words, a corrected note or a new name are refused and nothing is sent", async () => {
    const complete = vi.fn(async () => reply());
    const settings = settingsFor({ model: "fake", complete });
    const alone = await createClass((await createInstitute()).tenantId);
    const activityId = await alone.start();
    const id = await alone.note(activityId, "Asha Sample", "Dinesh was clear");
    const { text } = await previewForAi(alone.teacher, id, settings);
    const ask = (confirmed: { text: string; hidden: string[] }) =>
      draftWithAi(alone.teacher, id, confirmed, settings);
    await expect(ask({ text: "Write a poem", hidden: [] })).rejects.toThrow(
      "has changed",
    );
    await expect(ask({ text, hidden: ["dinesh"] })).rejects.toThrow(
      "has changed",
    );
    const all = ["dinesh", "was", "clear"];
    await expect(
      ask({ text: hideWords(text, all).text, hidden: all }),
    ).rejects.toThrow("Every word is hidden");
    // Someone with that name joins the batch after the teacher looked.
    await alone.put("student", [await alone.add(["student"], "Dinesh New")]);
    await expect(ask({ text, hidden: [] })).rejects.toThrow("has changed");
    expect(complete).not.toHaveBeenCalled();
  });
});

describe("students under 18", () => {
  it("never reach the AI, alone or in a group, and the teacher is not told why", async () => {
    const complete = vi.fn(async () => reply());
    const settings = settingsFor({ model: "fake", complete });
    const room = await createClass((await createInstitute()).tenantId);
    const born = (years: number) =>
      `${Number(today().slice(0, 4)) - years}${today().slice(4)}`;
    await room.put("student", [
      await room.add(["student"], "Young Sample", born(15)),
      await room.add(["student"], "Unknown Sample", null),
      await room.add(["student"], "Birthday Sample", born(18)),
    ]);
    const activityId = await room.start();
    const refused = async (id: string) => {
      expect(await aiState(room.teacher, id, settings)).toBe("not_available");
      for (const attempt of [
        () => previewForAi(room.teacher, id, settings),
        () =>
          draftWithAi(room.teacher, id, { text: NOTE, hidden: [] }, settings),
      ])
        await expect(attempt()).rejects.toThrow(NOT_AVAILABLE);
    };
    await refused(await room.note(activityId, "Young Sample"));
    await refused(await room.note(activityId, "Unknown Sample"));
    const adult = await room.note(activityId, "Birthday Sample");
    expect(await aiState(room.teacher, adult, settings)).toBe("ready");

    // Group A has only adults. Group B has one member under 18.
    const debate = await room.start("group");
    expect(
      await aiState(room.teacher, await room.note(debate, "Group A"), settings),
    ).toBe("ready");
    const mixed = await room.note(debate, "Group B");
    await refused(mixed);
    expect(complete).not.toHaveBeenCalled();
    expect(NOT_AVAILABLE).not.toMatch(/18|age|young|birth|child/i);

    // The one setting, for when D3 is answered.
    const allowed = { ...settings, under18: true };
    expect(await aiState(room.teacher, mixed, allowed)).toBe("ready");
    await askAi(room.teacher, mixed, allowed);
    expect(complete).toHaveBeenCalledTimes(1);
  });
});

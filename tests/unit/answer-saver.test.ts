import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AnswerSaver, RETRY_MS, type Answer } from "@/lib/answer-saver";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

function memory() {
  const kept = new Map<string, string>();
  return {
    kept,
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  };
}
type Reply = "saved" | "late" | "refused";

it("sends choices at once and words after a pause, each time only the newest", async () => {
  const sent: [string, Answer][] = [];
  const saver = new AnswerSaver("k", memory(), async (id, answer) => {
    sent.push([id, answer]);
    return "saved";
  });
  saver.change("a", 2);
  await vi.advanceTimersByTimeAsync(0);
  for (const words of ["C", "Co", "Could"]) saver.change("b", words, true);
  await vi.advanceTimersByTimeAsync(300);
  expect(sent).toEqual([["a", 2]]);
  await vi.advanceTimersByTimeAsync(500);
  expect(sent).toEqual([
    ["a", 2],
    ["b", "Could"],
  ]);
  expect(saver.getStatus()).toBe("saved");
});

it("keeps trying without a connection, and a reload loses nothing", async () => {
  const store = memory();
  let online = false;
  const sent: Answer[] = [];
  const send = async (_: string, answer: Answer): Promise<Reply> => {
    if (!online) throw new Error("offline");
    sent.push(answer);
    return "saved";
  };
  const first = new AnswerSaver("k", store, send);
  first.change("a", "Could I");
  await vi.advanceTimersByTimeAsync(RETRY_MS * 2);
  expect(first.getStatus()).toBe("offline");
  first.stop();
  const second = new AnswerSaver("k", store, send);
  expect([...second.unsent()]).toEqual([["a", "Could I"]]);
  online = true;
  expect(await second.flush()).toBe(true);
  expect(sent).toEqual(["Could I"]);
  expect(store.kept.size).toBe(0);
});

it("an answer changed while the old one is on its way is sent too, as the last one", async () => {
  const sent: Answer[] = [];
  let finish = () => {};
  const saver = new AnswerSaver("k", null, (_, answer) => {
    sent.push(answer);
    return new Promise((done) => (finish = () => done("saved")));
  });
  saver.change("a", 0);
  await vi.advanceTimersByTimeAsync(0);
  saver.change("a", 1);
  finish();
  await vi.advanceTimersByTimeAsync(0);
  finish();
  await vi.advanceTimersByTimeAsync(0);
  expect(sent).toEqual([0, 1]);
  expect(saver.getStatus()).toBe("saved");
});

it("stops when the server says the time is over", async () => {
  const store = memory();
  const send = vi.fn(async (): Promise<Reply> => "late");
  const saver = new AnswerSaver("k", store, send);
  saver.change("a", 1);
  await vi.advanceTimersByTimeAsync(0);
  expect(saver.getStatus()).toBe("late");
  saver.change("a", 2);
  await vi.advanceTimersByTimeAsync(RETRY_MS);
  expect(send).toHaveBeenCalledTimes(1);
  expect(store.kept.size).toBe(0);
});

it("handing in while an answer is on its way waits for it", async () => {
  let finish = () => {};
  const saver = new AnswerSaver(
    "k",
    null,
    () => new Promise((done) => (finish = () => done("saved"))),
  );
  saver.change("a", "Could I");
  const [first, second] = [saver.flush(), saver.flush()];
  finish();
  expect(await Promise.all([first, second])).toEqual([true, true]);
});

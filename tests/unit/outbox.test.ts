import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  clearNotes,
  deletedOn,
  keyOf,
  NoteOutbox,
  type NoteAddress,
  type OutNote,
  type SendResult,
  type ServerNote,
  type Store,
} from "@/lib/note-outbox";

/** Like the browser's localStorage. */
function memory(): Store & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    get length() {
      return data.size;
    },
    key: (index) => [...data.keys()][index] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}
const one: NoteAddress = { activityId: "a", kind: "person", targetId: "1" };
const two: NoteAddress = { ...one, targetId: "2" };
const value = (note: string) => ({ note, tags: [], mark: null });
const server = (note: string, revision: number, version = 0): ServerNote => ({
  ...value(note),
  evaluationId: "e",
  revision,
  version,
});

let store: ReturnType<typeof memory>;
let send: ReturnType<typeof vi.fn<(note: OutNote) => Promise<SendResult>>>;
const outbox = (owner = "me") => new NoteOutbox(owner, store, send);
const noteOf = (box: NoteOutbox, address = one) =>
  box.getSnapshot().notes.get(keyOf(address));

beforeEach(() => {
  vi.useFakeTimers();
  store = memory();
  let revision = 0;
  send = vi.fn(async (note: OutNote) => ({
    ok: true as const,
    saved: server(note.value.note, ++revision, note.finish ? 1 : 0),
  }));
});
afterEach(() => void vi.useRealTimers());

it("keeps every key press at once, and sends once the typing pauses", async () => {
  const box = outbox();
  for (const text of ["C", "Co", "Con"]) box.write(one, value(text), 0);
  expect(store.data.size).toBe(1);
  expect(send).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(800);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0]![0]).toMatchObject({
    value: value("Con"),
    base: 0,
  });
  // The server has it, so the device forgets it.
  expect(store.data.size).toBe(0);
  expect(box.getSnapshot().saved.get(keyOf(one))).toMatchObject({
    note: "Con",
    revision: 1,
  });
});

it("without a connection keeps the note, says so, and tries again", async () => {
  send.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  const box = outbox();
  box.write(one, value("Good"), 0, true);
  await vi.advanceTimersByTimeAsync(0);
  expect(noteOf(box)).toMatchObject({ state: "waiting", failed: "connection" });
  expect(store.data.size).toBe(1);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(send).toHaveBeenCalledTimes(2);
  expect(noteOf(box)).toBeUndefined();
});

it("sends at once when the connection returns, and after the page was closed", async () => {
  send.mockRejectedValue(new TypeError("Failed to fetch"));
  const first = outbox();
  first.write(one, value("Good"), 0);
  first.write(two, value("Clear"), 0, true);
  await vi.advanceTimersByTimeAsync(800);
  first.stop();
  send.mockResolvedValue({ ok: true, saved: server("x", 1) });
  const later = outbox();
  expect(noteOf(later, two)).toMatchObject({
    value: value("Clear"),
    finish: true,
  });
  later.sendAll();
  await vi.advanceTimersByTimeAsync(0);
  expect(later.getSnapshot().notes.size).toBe(0);
  expect(store.data.size).toBe(0);
});

it("what is typed while sending goes in the next request, from the new revision", async () => {
  let answer: (result: SendResult) => void = () => {};
  send.mockImplementationOnce(() => new Promise((done) => (answer = done)));
  const box = outbox();
  box.write(one, value("Good"), 0);
  await vi.advanceTimersByTimeAsync(800);
  box.write(one, value("Good start"), 0, true);
  await vi.advanceTimersByTimeAsync(800);
  expect(send).toHaveBeenCalledTimes(1);
  answer({ ok: true, saved: server("Good", 1) });
  await vi.advanceTimersByTimeAsync(0);
  expect(send).toHaveBeenCalledTimes(2);
  expect(send.mock.calls[1]![0]).toMatchObject({
    value: value("Good start"),
    base: 1,
    finish: true,
  });
});

it("shows both notes after a conflict, sends nothing by itself, and follows the choice", async () => {
  const theirs = server("Tablet", 4);
  send.mockResolvedValueOnce({ ok: false, theirs });
  const box = outbox();
  box.write(one, value("Phone"), 0, true);
  await vi.advanceTimersByTimeAsync(0);
  expect(noteOf(box)).toMatchObject({ state: "conflict", theirs });
  box.sendAll();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(send).toHaveBeenCalledTimes(1);
  box.keepMine(keyOf(one));
  await vi.advanceTimersByTimeAsync(0);
  expect(send.mock.calls[1]![0]).toMatchObject({
    value: value("Phone"),
    base: 4,
  });

  send.mockResolvedValueOnce({ ok: false, theirs });
  box.write(two, value("Phone"), 0);
  await vi.advanceTimersByTimeAsync(800);
  box.drop(keyOf(two));
  expect(box.getSnapshot().saved.get(keyOf(two))).toEqual(theirs);
  expect(store.data.size).toBe(0);
});

it("words of this device that arrived although the answer was lost are not a conflict", async () => {
  // The first try reached the server and its answer got lost; the second did not get there at all.
  send.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  const box = outbox();
  box.write(one, value("Good"), 0);
  await vi.advanceTimersByTimeAsync(800);
  send.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  box.write(one, value("Good start"), 0);
  await vi.advanceTimersByTimeAsync(800);
  box.stop();
  // Also after the page was closed and opened again.
  const later = outbox();
  send.mockResolvedValueOnce({ ok: false, theirs: server("Good", 1) });
  later.write(one, value("Good start, clear voice"), 0, true);
  await vi.advanceTimersByTimeAsync(1);
  expect(send).toHaveBeenCalledTimes(4);
  expect(send.mock.calls[3]![0]).toMatchObject({
    value: value("Good start, clear voice"),
    base: 1,
    finish: true,
  });
  expect(noteOf(later)).toBeUndefined();

  // An original is never written over, and neither are words that this device did not send.
  for (const theirs of [server("Good", 2, 1), server("Tablet", 2)]) {
    send.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    later.write(two, value("Good"), 0);
    await vi.advanceTimersByTimeAsync(800);
    send.mockResolvedValueOnce({ ok: false, theirs });
    later.write(two, value("Good and long"), 0, true);
    await vi.advanceTimersByTimeAsync(0);
    expect(noteOf(later, two)).toMatchObject({ state: "conflict", theirs });
    later.drop(keyOf(two));
  }
});

it("a refusal is not sent again and again", async () => {
  send.mockResolvedValueOnce({ ok: false, refused: "The highest mark is 10." });
  const box = outbox();
  box.write(one, value("Good"), 0, true);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(send).toHaveBeenCalledTimes(1);
  expect(noteOf(box)).toMatchObject({
    state: "refused",
    message: "The highest mark is 10.",
  });
});

it("signing out removes every note, also one that is being sent, and nothing else", async () => {
  let answer: (result: SendResult) => void = () => {};
  send.mockImplementationOnce(() => new Promise((done) => (answer = done)));
  store.setItem("other", "stays");
  const box = outbox();
  box.write(one, value("Good"), 0, true);
  box.write(two, value("Clear"), 0);
  await vi.advanceTimersByTimeAsync(0);
  box.clear();
  answer({ ok: true, saved: server("Good", 1) });
  await vi.advanceTimersByTimeAsync(60_000);
  expect([...store.data.keys()]).toEqual(["other"]);
  expect(send).toHaveBeenCalledTimes(1);
});

it("someone else's notes on a shared device are removed, not shown or sent", async () => {
  outbox("first").write(one, value("Private"), 0);
  const box = outbox("second");
  expect(box.getSnapshot().notes.size).toBe(0);
  expect(store.data.size).toBe(0);
  clearNotes(store);
});

it("says so when the browser refuses to keep anything, and still sends", async () => {
  store.setItem = () => {
    throw new Error("QuotaExceededError");
  };
  const box = outbox();
  box.write(one, value("Good"), 0, true);
  expect(box.getSnapshot().keeps).toBe(false);
  await vi.advanceTimersByTimeAsync(0);
  expect(send).toHaveBeenCalledTimes(1);
});

it("waits without asking again when the sign-in has run out", async () => {
  send.mockResolvedValueOnce({ ok: false, signedOut: true });
  const box = outbox();
  box.write(one, value("Good"), 0, true);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(send).toHaveBeenCalledTimes(1);
  expect(noteOf(box)).toMatchObject({ state: "waiting", failed: "signed_out" });
  expect(store.data.size).toBe(1);
  outbox().sendAll();
  await vi.advanceTimersByTimeAsync(0);
  expect(store.data.size).toBe(0);
});

it("keeps ids and what was typed, and no name of a student", () => {
  outbox().write(one, value("Good"), 0);
  const [stored] = store.data.values();
  expect(JSON.parse(stored!)).toEqual({
    address: one,
    value: value("Good"),
    base: 0,
    finish: false,
    since: Date.now(),
    state: "waiting",
  });
});

it("deletes a note that could not be sent for 7 days, and says so", async () => {
  send.mockRejectedValue(new TypeError("Failed to fetch"));
  const first = outbox();
  first.write(one, value("Old"), 0, true);
  const start = Date.now();
  await vi.advanceTimersByTimeAsync(0);
  first.stop();
  vi.setSystemTime(start + 6.9 * 86_400_000);
  const before = outbox();
  // Typing again does not start the seven days again.
  before.write(one, value("Old, still"), 0);
  expect(deletedOn(noteOf(before)!).getTime()).toBe(start + 7 * 86_400_000);
  before.write(two, value("New"), 0);
  before.stop();
  vi.setSystemTime(start + 7 * 86_400_000);
  const after = outbox();
  expect(noteOf(after)).toBeUndefined();
  expect(noteOf(after, two)).toBeDefined();
  expect(after.getSnapshot().expired).toBe(1);
  expect(store.data.size).toBe(1);

  // The same for a page that is never closed.
  vi.setSystemTime(start + 15 * 86_400_000);
  after.sendAll();
  expect(after.getSnapshot()).toMatchObject({ expired: 2 });
  expect(store.data.size).toBe(0);
});

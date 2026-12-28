/**
 * Sends each answer until the server has it, one at a time and in order. What was not sent yet is also kept in this
 * browser tab, so a reload without a connection loses nothing. It goes when the tab closes.
 */
export type SaveStatus = "saved" | "saving" | "offline" | "late" | "refused";
export type Answer = string | number;
type Send = (
  id: string,
  answer: Answer,
) => Promise<"saved" | "late" | "refused">;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const RETRY_MS = 2000;
const TYPING_MS = 700;

export class AnswerSaver {
  private waiting: Map<string, Answer>;
  private timer?: ReturnType<typeof setTimeout>;
  private running: Promise<boolean> | null = null;
  private stopped = false;
  private listeners = new Set<() => void>();
  private status: SaveStatus = "saved";

  constructor(
    private key: string,
    private store: Store | null,
    private send: Send,
  ) {
    let kept: [string, Answer][] = [];
    try {
      kept = JSON.parse(store?.getItem(key) ?? "[]");
    } catch {
      // Not ours, or damaged. The server still has what it had.
    }
    this.waiting = new Map(kept);
    if (this.waiting.size > 0) this.status = "saving";
  }

  getStatus = () => this.status;
  /** Answers that the server does not have yet. */
  unsent = (): ReadonlyMap<string, Answer> => this.waiting;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private set(status: SaveStatus) {
    this.status = status;
    for (const listener of this.listeners) listener();
  }
  private keep() {
    try {
      if (this.waiting.size > 0)
        this.store?.setItem(this.key, JSON.stringify([...this.waiting]));
      else this.store?.removeItem(this.key);
    } catch {
      // A full or closed store only means that a reload loses the last words.
    }
  }

  /** `soon` waits for a pause in the typing. */
  change(id: string, answer: Answer, soon = false) {
    if (this.stopped) return;
    this.waiting.delete(id);
    this.waiting.set(id, answer);
    this.keep();
    if (this.status !== "offline") this.set("saving");
    this.plan(soon ? TYPING_MS : 0);
  }
  private plan(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), ms);
  }

  /** True when the server has everything. Asked again while it is sending, it waits for the same answers. */
  flush(): Promise<boolean> {
    clearTimeout(this.timer);
    if (this.stopped) return Promise.resolve(this.waiting.size === 0);
    this.running ??= this.sendAll().finally(() => (this.running = null));
    return this.running;
  }
  private async sendAll(): Promise<boolean> {
    while (this.waiting.size > 0) {
      const [id, answer] = [...this.waiting][0]!;
      let result: Awaited<ReturnType<Send>>;
      try {
        result = await this.send(id, answer);
      } catch {
        this.set("offline");
        this.plan(RETRY_MS);
        return false;
      }
      if (result === "late") {
        this.stopped = true;
        this.waiting.clear();
        this.keep();
        this.set("late");
        return true;
      }
      // Changed while it was on its way: the newer one is still waiting.
      if (this.waiting.get(id) === answer) this.waiting.delete(id);
      this.keep();
      if (result === "refused") {
        this.set("refused");
        return false;
      }
    }
    this.set("saved");
    return true;
  }
  stop() {
    clearTimeout(this.timer);
  }
}

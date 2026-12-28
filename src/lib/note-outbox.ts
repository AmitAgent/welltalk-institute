/**
 * Notes on their way from this device to the server. Every key press is written to the device first and sent a moment
 * later, so a lost connection, a closed tab or a flat battery loses nothing. It knows no React and no Next.js.
 */
export type NoteValue = { note: string; tags: string[]; mark: number | null };
export type ServerNote = NoteValue & {
  evaluationId: string | null;
  /** Goes up with every change on the server. */
  revision: number;
  /** 0 while it is still being written, 1 for the original, more after corrections. */
  version: number;
};
export type SendResult =
  | { ok: true; saved: ServerNote }
  /** Another device was first. Nothing was written. */
  | { ok: false; theirs: ServerNote }
  /** Asking again will not help. */
  | { ok: false; refused: string }
  /** The sign-in ran out. The note stays on the device until the same person is back. */
  | { ok: false; signedOut: true };

export type NoteAddress = {
  activityId: string;
  kind: "person" | "group";
  targetId: string;
};
export type OutNote = {
  address: NoteAddress;
  value: NoteValue;
  base: number;
  finish: boolean;
  /** When it was first kept on this device without having arrived, in milliseconds. */
  since: number;
  /** Sent without hearing back. The server may have one of them. */
  tried?: NoteValue[];
  state: "waiting" | "sending" | "conflict" | "refused";
  /** Why the last try did not arrive. It stays until one does. */
  failed?: "connection" | "signed_out";
  theirs?: ServerNote;
  message?: string;
};

export type Store = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem" | "key" | "length"
>;
type Send = (note: OutNote) => Promise<SendResult>;

const PREFIX = "welltalk-note:";
export const keyOf = ({ activityId, kind, targetId }: NoteAddress) =>
  `${activityId}:${kind}:${targetId}`;

const keysIn = (store: Store) =>
  Array.from({ length: store.length }, (_, index) => store.key(index)).filter(
    (key): key is string => !!key?.startsWith(PREFIX),
  );
/** At sign-out, and for notes someone else left on a shared device. */
export function clearNotes(store: Store, keepOwner?: string) {
  for (const key of keysIn(store))
    if (!keepOwner || !key.startsWith(`${PREFIX}${keepOwner}:`))
      store.removeItem(key);
}

export type Snapshot = {
  notes: ReadonlyMap<string, OutNote>;
  /** The newest answer for each note sent since the page was opened. */
  saved: ReadonlyMap<string, ServerNote>;
  /** False when the browser refuses to store anything, such as in some private windows. */
  keeps: boolean;
  /** Notes deleted from this device since the page was opened, because they were too old. */
  expired: number;
};
export const EMPTY_SNAPSHOT: Snapshot = {
  notes: new Map(),
  saved: new Map(),
  keeps: true,
  expired: 0,
};

/** A device can be lost or shared, so an unsent note does not stay on it for ever. */
export const KEEP_DAYS = 7;
const DAY_MS = 86_400_000;
export const deletedOn = (note: Pick<OutNote, "since">) =>
  new Date(note.since + KEEP_DAYS * DAY_MS);
const isExpired = (note: OutNote) => Date.now() >= deletedOn(note).getTime();

/** How many unanswered tries are remembered. */
const TRIED = 10;
const sameNote = (a: NoteValue, b: NoteValue) =>
  a.note === b.note &&
  a.mark === b.mark &&
  [...a.tags].sort().join("\n") === [...b.tags].sort().join("\n");

const TYPING_MS = 800;
const RETRY_MS = 10_000;

export class NoteOutbox {
  private snapshot: Snapshot = EMPTY_SNAPSHOT;
  private listeners = new Set<() => void>();
  private timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private owner: string,
    private store: Store,
    private send: Send,
  ) {
    clearNotes(store, owner);
    const start = `${PREFIX}${owner}:`;
    const notes = new Map<string, OutNote>();
    let expired = 0;
    for (const key of keysIn(store)) {
      try {
        const note = JSON.parse(store.getItem(key)!) as OutNote;
        // A try that was running when the page closed is made again.
        if (note.state === "sending") note.state = "waiting";
        note.since ??= Date.now();
        if (isExpired(note)) {
          store.removeItem(key);
          expired++;
          continue;
        }
        notes.set(key.slice(start.length), note);
      } catch {
        store.removeItem(key);
      }
    }
    this.snapshot = { ...EMPTY_SNAPSHOT, notes, expired };
  }

  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private change(next: Partial<Snapshot>) {
    this.snapshot = { ...this.snapshot, ...next };
    for (const listener of this.listeners) listener();
  }

  private put(key: string, note: OutNote | null, saved?: ServerNote) {
    const notes = new Map(this.snapshot.notes);
    let { keeps } = this.snapshot;
    const place = `${PREFIX}${this.owner}:${key}`;
    if (note) notes.set(key, note);
    else notes.delete(key);
    try {
      if (note) this.store.setItem(place, JSON.stringify(note));
      else this.store.removeItem(place);
    } catch {
      keeps = false;
    }
    this.change({
      notes,
      keeps,
      ...(saved && { saved: new Map(this.snapshot.saved).set(key, saved) }),
    });
  }

  /** Keeps what was typed and sends it soon, or at once when it is finished. */
  write(address: NoteAddress, value: NoteValue, base: number, finish = false) {
    const key = keyOf(address);
    const old = this.snapshot.notes.get(key);
    this.put(key, {
      address,
      value,
      // While a try is running or both notes are shown, its own base still counts.
      base: old?.base ?? base,
      finish,
      since: old?.since ?? Date.now(),
      state:
        old?.state === "sending" || old?.state === "conflict"
          ? old.state
          : "waiting",
      failed: old?.failed,
      theirs: old?.theirs,
      tried: old?.tried,
    });
    this.schedule(key, finish ? 0 : TYPING_MS);
  }

  private schedule(key: string, ms: number) {
    clearTimeout(this.timers.get(key));
    this.timers.set(
      key,
      setTimeout(() => void this.sendOne(key), ms),
    );
  }

  /** When the connection comes back, or the page is opened again. */
  sendAll = () => {
    this.expire();
    for (const key of this.snapshot.notes.keys()) this.schedule(key, 0);
  };

  /** For a page that stays open for days. */
  private expire() {
    const old = [...this.snapshot.notes].filter(([, note]) => isExpired(note));
    for (const [key] of old) {
      clearTimeout(this.timers.get(key));
      this.put(key, null);
    }
    if (old.length > 0)
      this.change({ expired: this.snapshot.expired + old.length });
  }

  private async sendOne(key: string) {
    this.expire();
    const sent = this.snapshot.notes.get(key);
    if (sent?.state !== "waiting") return;
    this.put(key, {
      ...sent,
      state: "sending",
      tried: [...(sent.tried ?? []), sent.value].slice(-TRIED),
    });
    let result: SendResult;
    try {
      result = await this.send(sent);
    } catch {
      const now = this.snapshot.notes.get(key);
      if (!now) return;
      this.put(key, { ...now, state: "waiting", failed: "connection" });
      this.schedule(key, RETRY_MS);
      return;
    }
    const now = this.snapshot.notes.get(key);
    // Signed out meanwhile.
    if (!now) return;
    if (result.ok) {
      const typedMore = now.value !== sent.value || now.finish !== sent.finish;
      if (!typedMore) return this.put(key, null, result.saved);
      this.put(
        key,
        {
          ...now,
          state: "waiting",
          failed: undefined,
          since: Date.now(),
          tried: undefined,
          base: result.saved.revision,
        },
        result.saved,
      );
      return this.schedule(key, now.finish ? 0 : TYPING_MS);
    }
    if (
      "theirs" in result &&
      result.theirs.version === 0 &&
      now.tried?.some((words) => sameNote(words, result.theirs))
    ) {
      // Not another device: an earlier try of this one had arrived, and only its answer was lost.
      this.put(key, {
        ...now,
        state: "waiting",
        failed: undefined,
        base: result.theirs.revision,
      });
      return this.schedule(key, 0);
    }
    if ("signedOut" in result)
      this.put(key, { ...now, state: "waiting", failed: "signed_out" });
    else if ("theirs" in result)
      this.put(key, {
        ...now,
        state: "conflict",
        failed: undefined,
        theirs: result.theirs,
      });
    else
      this.put(key, {
        ...now,
        state: "refused",
        failed: undefined,
        message: result.refused,
      });
  }

  /** The person has seen both notes and chooses this device's. */
  keepMine(key: string) {
    const note = this.snapshot.notes.get(key);
    if (!note?.theirs) return;
    this.put(key, {
      ...note,
      base: note.theirs.revision,
      theirs: undefined,
      state: "waiting",
    });
    this.schedule(key, 0);
  }

  /** Drops what is on this device: the other note was chosen, or this one cannot be sent. */
  drop(key: string) {
    clearTimeout(this.timers.get(key));
    this.put(key, null, this.snapshot.notes.get(key)?.theirs);
  }

  clear() {
    for (const timer of this.timers.values()) clearTimeout(timer);
    clearNotes(this.store);
    this.change({ notes: new Map(), expired: 0 });
  }

  stop() {
    for (const timer of this.timers.values()) clearTimeout(timer);
  }
}

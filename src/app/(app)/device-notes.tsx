"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { signOutAction } from "@/app/sign-in/actions";
import { Button, TextLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import {
  deletedOn,
  EMPTY_SNAPSHOT,
  KEEP_DAYS,
  NoteOutbox,
} from "@/lib/note-outbox";
import { clearDrafts } from "@/lib/tab-drafts";
import { sendNoteAction } from "./note-actions";

/** One outbox for the whole app, so a note keeps going out after the teacher has left its page. */
let current: { owner: string; outbox: NoteOutbox } | null = null;

export function outboxOf(owner: string): NoteOutbox {
  if (current?.owner !== owner) {
    current?.outbox.stop();
    current = {
      owner,
      outbox: new NoteOutbox(owner, window.localStorage, (note) =>
        sendNoteAction(note.address, note.value, {
          base: note.base,
          finish: note.finish,
          writer: owner,
        }),
      ),
    };
  }
  return current.outbox;
}

export const useOutbox = (owner: string) =>
  useSyncExternalStore(
    (listener) => outboxOf(owner).subscribe(listener),
    () => outboxOf(owner).getSnapshot(),
    () => EMPTY_SNAPSHOT,
  );

function clearTab(keep?: string) {
  try {
    clearDrafts(window.sessionStorage, keep);
  } catch {
    // This browser keeps nothing, so there is nothing to remove.
  }
}

/** On every signed-in page: sends what was left, and removes what someone else left on this device. */
export function DeviceNotes({ owner }: { owner: string }) {
  useEffect(() => {
    clearTab(owner);
    const outbox = outboxOf(owner);
    outbox.sendAll();
    window.addEventListener("online", outbox.sendAll);
    return () => window.removeEventListener("online", outbox.sendAll);
  }, [owner]);
  return null;
}

const notesText = (n: number) => (n === 1 ? "1 note" : `${n} notes`);

const dateText = (date: Date) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" }).format(
    date,
  );

/** Wherever a teacher starts. Nothing is shown while every note has arrived. */
export function UnsentNotes({ owner }: { owner: string }) {
  const { notes, expired } = useOutbox(owner);
  const stuck = [...notes.values()]
    .filter(
      (note) =>
        note.failed || note.state === "conflict" || note.state === "refused",
    )
    .sort((a, b) => a.since - b.since);
  const first = stuck[0];
  if (!first && expired === 0) return null;
  return (
    <div
      role="status"
      className="flex flex-col items-start gap-12 rounded-panel border border-line bg-surface p-16"
    >
      {expired > 0 && (
        <p>
          <strong>{notesText(expired)} deleted from this device</strong>
          <br />
          Not sent within {KEEP_DAYS} days. If the note is not in WellTalk,
          write it again.
        </p>
      )}
      {first && (
        <>
          <p>
            <strong>{notesText(stuck.length)} only on this device</strong>
            <br />
            Not saved in WellTalk yet. Do not sign out before it is. Deleted
            from this device on {dateText(deletedOn(first))}.
          </p>
          <TextLink
            href={`/activities/${first.address.activityId}/notes?for=${first.address.kind}:${first.address.targetId}`}
          >
            Open the note
          </TextLink>
        </>
      )}
    </div>
  );
}

export function SignOutButton({ owner }: { owner: string }) {
  const { notes } = useOutbox(owner);
  const [asking, setAsking] = useState(false);
  const signOut = () => {
    outboxOf(owner).clear();
    clearTab();
    return signOutAction();
  };
  return (
    <>
      <form
        action={signOut}
        onSubmit={(event) => {
          if (notes.size === 0) return;
          event.preventDefault();
          setAsking(true);
        }}
      >
        <Button type="submit" variant="secondary" wide>
          Sign out
        </Button>
      </form>
      <Dialog
        open={asking}
        onClose={() => setAsking(false)}
        title={`${notesText(notes.size)} not saved in WellTalk yet`}
        closeLabel="Stay signed in"
        actions={
          <form action={signOut}>
            <Button type="submit">Delete and sign out</Button>
          </form>
        }
      >
        Signing out deletes what is only on this device. Stay signed in until
        there is a connection to keep it.
      </Dialog>
    </>
  );
}

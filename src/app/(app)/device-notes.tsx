"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { signOutAction } from "@/app/sign-in/actions";
import { Button, TextLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EMPTY_SNAPSHOT, NoteOutbox } from "@/lib/note-outbox";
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

/** On every signed-in page: sends what was left, and removes what someone else left on this device. */
export function DeviceNotes({ owner }: { owner: string }) {
  useEffect(() => {
    const outbox = outboxOf(owner);
    outbox.sendAll();
    window.addEventListener("online", outbox.sendAll);
    return () => window.removeEventListener("online", outbox.sendAll);
  }, [owner]);
  return null;
}

const notesText = (n: number) => (n === 1 ? "1 note" : `${n} notes`);

/** For the teacher's home. Nothing is shown while every note has arrived. */
export function UnsentNotes({ owner }: { owner: string }) {
  const { notes } = useOutbox(owner);
  const stuck = [...notes.values()].filter(
    (note) =>
      note.failed || note.state === "conflict" || note.state === "refused",
  );
  const first = stuck[0];
  if (!first) return null;
  const { activityId, kind, targetId } = first.address;
  return (
    <div
      role="status"
      className="flex flex-col items-start gap-12 rounded-panel border border-line bg-surface p-16"
    >
      <p>
        <strong>{notesText(stuck.length)} only on this device</strong>
        <br />
        Not saved in WellTalk yet. Do not sign out before it is.
      </p>
      <TextLink
        href={`/activities/${activityId}/notes?for=${kind}:${targetId}`}
      >
        Open the note
      </TextLink>
    </div>
  );
}

export function SignOutButton({ owner }: { owner: string }) {
  const { notes } = useOutbox(owner);
  const [asking, setAsking] = useState(false);
  const signOut = () => {
    outboxOf(owner).clear();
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

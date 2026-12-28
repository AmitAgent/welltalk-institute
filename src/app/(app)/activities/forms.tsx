"use client";

import { useForm } from "@/app/use-form";
import { NO_ANSWER, orNoAnswer } from "@/lib/no-answer";
import { useActionState, useId, useState } from "react";
import type { Errors, FormState } from "@/app/form-state";
import { Button } from "@/components/ui/button";
import { ActionButton, ConfirmButton } from "@/components/ui/confirm-button";
import { Select, TextArea, TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import type { ActivityStatus, Group, Participant } from "@/modules/activities";
import {
  archiveActivityAction,
  deleteActivityAction,
  saveActivityAction,
  savePeopleAction,
  statusAction,
  updateListAction,
} from "./actions";

export type ActivityValues = Record<
  | "batchId"
  | "title"
  | "type"
  | "heldOn"
  | "instructions"
  | "mode"
  | "criteria"
  | "maxMark"
  | "showMarks",
  string
>;

export function ActivityForm({
  id,
  batches,
  suggestions,
  initial,
}: {
  id?: string;
  /** Left out when the batch can no longer change. */
  batches?: { id: string; name: string }[];
  suggestions: string[];
  initial: ActivityValues;
}) {
  const [{ errors, values }, action, pending] = useForm(
    saveActivityAction.bind(null, id ?? null),
    { errors: {}, values: initial } satisfies FormState as FormState,
  );
  const listId = useId();
  return (
    <form action={action} className="flex max-w-[32rem] flex-col gap-24">
      {batches && (
        <Select
          key={`batch-${values.batchId}`}
          label="Batch"
          name="batchId"
          defaultValue={values.batchId}
          error={errors.batchId}
        >
          {batches.length !== 1 && <option value="">Choose a batch</option>}
          {batches.map((batch) => (
            <option key={batch.id} value={batch.id}>
              {batch.name}
            </option>
          ))}
        </Select>
      )}
      <TextField
        label="Title"
        name="title"
        autoComplete="off"
        defaultValue={values.title}
        error={errors.title}
      />
      <TextField
        label="Kind of activity"
        hint="Choose a suggestion or write your own."
        name="type"
        list={listId}
        autoComplete="off"
        defaultValue={values.type}
        error={errors.type}
      />
      <datalist id={listId}>
        {suggestions.map((type) => (
          <option key={type} value={type} />
        ))}
      </datalist>
      <TextField
        label="Day"
        hint="Students who are in the batch on this day are on the list."
        name="heldOn"
        type="date"
        defaultValue={values.heldOn}
        error={errors.heldOn}
      />
      <Select
        key={`mode-${values.mode}`}
        label="Who speaks"
        name="mode"
        defaultValue={values.mode}
        error={errors.mode}
      >
        <option value="individual">Each student alone</option>
        <option value="group">Groups</option>
      </Select>
      <TextArea
        label="Instructions"
        optional
        name="instructions"
        defaultValue={values.instructions}
        error={errors.instructions}
      />
      <TextArea
        label="What you look at"
        optional
        hint="One on each line, such as Fluency. You can tap them while writing a note."
        name="criteria"
        defaultValue={values.criteria}
        error={errors.criteria}
      />
      <TextField
        label="Highest mark"
        optional
        hint="Leave it empty for an activity without marks."
        name="maxMark"
        inputMode="numeric"
        autoComplete="off"
        defaultValue={values.maxMark}
        error={errors.maxMark}
      />
      <Select
        label="Do students see their mark?"
        hint="Only together with feedback you have shared."
        name="showMarks"
        defaultValue={values.showMarks}
        error={errors.showMarks}
      >
        <option value="no">No, only teachers see it</option>
        <option value="yes">Yes</option>
      </Select>
      <FormError>{errors.form}</FormError>
      <div>
        <Button type="submit" wide pending={pending && "Saving"}>
          {id ? "Save" : "Add activity"}
        </Button>
      </div>
    </form>
  );
}

const GROUP_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function PeopleForm({
  id,
  grouped,
  groups: oldGroups,
  people: oldPeople,
}: {
  id: string;
  grouped: boolean;
  groups: Group[];
  people: Participant[];
}) {
  const [groups, setGroups] = useState(
    oldGroups.map(({ id, name }) => ({ key: id, name })),
  );
  const [people, setPeople] = useState(oldPeople);
  const [made, setMade] = useState(0);
  const [errors, action, pending] = useActionState(
    () =>
      orNoAnswer<Errors>(
        () =>
          savePeopleAction(id, {
            groups,
            people: people.map(({ id, groupId, presenter, absent }) => ({
              id,
              group: groupId,
              presenter,
              absent,
            })),
          }),
        () => ({ form: NO_ANSWER }),
      ),
    {},
  );
  const change = (personId: string, next: Partial<Participant>) =>
    setPeople((all) =>
      all.map((person) =>
        person.id === personId ? { ...person, ...next } : person,
      ),
    );
  const addGroup = () => {
    const name = `Group ${GROUP_LETTERS[groups.length] ?? groups.length + 1}`;
    setGroups((all) => [...all, { key: `new-${made}`, name }]);
    setMade(made + 1);
  };
  const removeGroup = (key: string) => {
    setGroups((all) => all.filter((group) => group.key !== key));
    setPeople((all) =>
      all.map((person) =>
        person.groupId === key ? { ...person, groupId: null } : person,
      ),
    );
  };
  return (
    <form action={action} className="flex max-w-[40rem] flex-col gap-40">
      {grouped && (
        <section className="flex flex-col gap-16">
          <h2 className="text-22">Groups</h2>
          {groups.map((group, index) => (
            <div key={group.key} className="flex items-end gap-12">
              <div className="min-w-0 flex-1">
                <TextField
                  label={`Name of group ${index + 1}`}
                  value={group.name}
                  autoComplete="off"
                  onChange={(event) => {
                    const name = event.target.value;
                    setGroups((all) =>
                      all.map((g) =>
                        g.key === group.key ? { ...g, name } : g,
                      ),
                    );
                  }}
                />
              </div>
              <Button variant="quiet" onClick={() => removeGroup(group.key)}>
                Remove<span className="sr-only"> {group.name}</span>
              </Button>
            </div>
          ))}
          <FormError>{errors.groups}</FormError>
          <div>
            <Button variant="secondary" onClick={addGroup}>
              Add a group
            </Button>
          </div>
        </section>
      )}
      <section className="flex flex-col gap-12">
        <h2 className="text-22">Students</h2>
        <p className="text-ink-muted">
          Everyone who is not marked absent took part.
        </p>
        <ul className="divide-y divide-line border-y border-line">
          {people.map((person) => (
            <li
              key={person.id}
              className="flex flex-col gap-8 py-12 tablet:flex-row tablet:items-center tablet:justify-between tablet:gap-16"
            >
              <strong className="min-w-0 [overflow-wrap:anywhere]">
                {person.name}
              </strong>
              <div className="flex flex-wrap items-center gap-x-24 gap-y-8">
                {grouped && (
                  <>
                    <div className="w-full tablet:w-[11rem]">
                      <Select
                        label={`Group of ${person.name}`}
                        hideLabel
                        optional
                        value={person.groupId ?? ""}
                        onChange={(event) =>
                          change(person.id, {
                            groupId: event.target.value || null,
                          })
                        }
                      >
                        <option value="">No group yet</option>
                        {groups.map((group) => (
                          <option key={group.key} value={group.key}>
                            {group.name}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <Check
                      label="Presenter"
                      about={person.name}
                      checked={person.presenter && !person.absent}
                      onChange={(presenter) => change(person.id, { presenter })}
                    />
                  </>
                )}
                <Check
                  label="Absent"
                  about={person.name}
                  checked={person.absent}
                  onChange={(absent) => change(person.id, { absent })}
                />
              </div>
            </li>
          ))}
        </ul>
      </section>
      <FormError>{errors.form}</FormError>
      <div>
        <Button type="submit" wide pending={pending && "Saving"}>
          Save
        </Button>
      </div>
    </form>
  );
}

const Check = ({
  label,
  about,
  checked,
  onChange,
}: {
  label: string;
  about: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) => (
  <label className="flex min-h-tap items-center gap-8">
    <input
      type="checkbox"
      checked={checked}
      onChange={(event) => onChange(event.target.checked)}
      className="size-24 flex-none accent-brand"
    />
    {label}
    <span className="sr-only">: {about}</span>
  </label>
);

const STATUS_BUTTON: Record<ActivityStatus, [string, string]> = {
  draft: ["Back to draft", "Changing"],
  ready: ["Mark as ready", "Changing"],
  in_progress: ["Start", "Starting"],
  completed: ["Complete", "Completing"],
};

export function StatusButton({
  id,
  to,
  text,
  main,
}: {
  id: string;
  to: ActivityStatus;
  text?: string;
  main?: boolean;
}) {
  const [label, busy] = STATUS_BUTTON[to];
  return (
    <ActionButton
      text={text ?? label}
      busy={busy}
      variant={main ? "primary" : "secondary"}
      action={() => statusAction(id, to)}
    />
  );
}

export const UpdateListButton = ({ id }: { id: string }) => (
  <ActionButton
    text="Update the list"
    busy="Updating"
    action={() => updateListAction(id)}
  />
);

export function PutAwayButton({
  id,
  archived,
  hasNotes,
}: {
  id: string;
  archived: boolean;
  hasNotes: boolean;
}) {
  if (archived)
    return (
      <ActionButton
        text="Restore this activity"
        busy="Restoring"
        action={() => archiveActivityAction(id, false)}
      />
    );
  return (
    <div className="flex flex-col gap-12">
      <ConfirmButton
        text="Archive this activity"
        busy="Archiving"
        title="Archive this activity?"
        keep="Keep it"
        action={() => archiveActivityAction(id, true)}
      >
        It leaves your lists. Notes and feedback stay, students keep what was
        shared with them, and you can restore it.
      </ConfirmButton>
      {!hasNotes && (
        <ConfirmButton
          text="Delete this activity"
          busy="Deleting"
          title="Delete this activity?"
          keep="Keep it"
          action={() => deleteActivityAction(id)}
        >
          It has no notes, so it can be deleted. This cannot be undone.
        </ConfirmButton>
      )}
    </div>
  );
}

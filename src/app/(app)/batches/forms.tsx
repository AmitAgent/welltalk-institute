"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/form-state";
import { Button } from "@/components/ui/button";
import { Select, TextField } from "@/components/ui/field";
import { FormError } from "@/components/ui/form-error";
import { RowList } from "@/components/ui/person-row";
import type { PlaceKind } from "@/modules/batches";
import {
  addPlacesAction,
  changeDatesAction,
  moveAction,
  saveBatchAction,
  saveCourseAction,
  saveStudentViewAction,
} from "./actions";

const FORM = "flex max-w-[32rem] flex-col gap-24";
const start = (values: Record<string, string> = {}): FormState => ({
  errors: {},
  values,
});
type Option = { id: string; name: string };

export function CourseForm({ id, name }: { id?: string; name?: string }) {
  const [{ errors, values }, action, pending] = useActionState(
    saveCourseAction.bind(null, id ?? null),
    start({ name: name ?? "" }),
  );
  return (
    <form action={action} className={FORM}>
      <TextField
        label="Course name"
        name="name"
        autoComplete="off"
        defaultValue={values.name}
        error={errors.name}
      />
      <FormError>{errors.form}</FormError>
      <div>
        <Button type="submit" wide pending={pending && "Saving"}>
          {id ? "Save" : "Add course"}
        </Button>
      </div>
    </form>
  );
}

export function BatchForm({
  id,
  courses,
  initial,
}: {
  id?: string;
  courses: Option[];
  initial: Record<"courseId" | "name" | "startsOn" | "endsOn", string>;
}) {
  const [{ errors, values }, action, pending] = useActionState(
    saveBatchAction.bind(null, id ?? null),
    start(initial),
  );
  return (
    <form action={action} className={FORM}>
      {/* The key redraws the list with the chosen course, because React empties a form after sending it. */}
      <Select
        key={values.courseId}
        label="Course"
        name="courseId"
        defaultValue={values.courseId}
        error={errors.courseId}
      >
        <option value="">Choose a course</option>
        {courses.map((course) => (
          <option key={course.id} value={course.id}>
            {course.name}
          </option>
        ))}
      </Select>
      <TextField
        label="Batch name"
        name="name"
        autoComplete="off"
        defaultValue={values.name}
        error={errors.name}
      />
      <TextField
        label="First day"
        optional
        name="startsOn"
        type="date"
        defaultValue={values.startsOn}
        error={errors.startsOn}
      />
      <TextField
        label="Last day"
        optional
        hint="For your information. The batch stays open until you archive it."
        name="endsOn"
        type="date"
        defaultValue={values.endsOn}
        error={errors.endsOn}
      />
      <FormError>{errors.form}</FormError>
      <div>
        <Button type="submit" wide pending={pending && "Saving"}>
          {id ? "Save" : "Add batch"}
        </Button>
      </div>
    </form>
  );
}

export function StudentViewForm({
  id,
  initial,
}: {
  id: string;
  initial: Record<"showMarks" | "groupFeedback", string>;
}) {
  const [{ errors, values }, action, pending] = useActionState(
    saveStudentViewAction.bind(null, id),
    start(initial),
  );
  return (
    <form action={action} className={FORM}>
      <p>
        This counts at once, also for feedback that is already shared in this
        batch.
      </p>
      <Select
        key={`marks-${values.showMarks}`}
        label="Do students see marks?"
        hint="Only beside feedback that a teacher has shared."
        name="showMarks"
        defaultValue={values.showMarks}
        error={errors.showMarks}
      >
        <option value="no">No, only teachers see them</option>
        <option value="yes">Yes</option>
      </Select>
      <Select
        key={`group-${values.groupFeedback}`}
        label="After a group activity, a student sees"
        hint="Nobody ever sees the feedback for another member."
        name="groupFeedback"
        defaultValue={values.groupFeedback}
        error={errors.groupFeedback}
      >
        <option value="both">The group&apos;s feedback and their own</option>
        <option value="group">Only the group&apos;s feedback</option>
        <option value="own">Only their own feedback</option>
      </Select>
      <FormError>{errors.form}</FormError>
      <div>
        <Button
          type="submit"
          variant="secondary"
          wide
          pending={pending && "Saving"}
        >
          Save what students see
        </Button>
      </div>
    </form>
  );
}

function DateFields({ errors, values }: FormState) {
  return (
    <>
      <TextField
        label="First day in this batch"
        name="startsOn"
        type="date"
        defaultValue={values.startsOn}
        error={errors.startsOn}
      />
      <TextField
        label="Last day in this batch"
        optional
        hint="Leave it empty if you do not know yet."
        name="lastDay"
        type="date"
        defaultValue={values.lastDay}
        error={errors.lastDay}
      />
    </>
  );
}

export function AddPeopleForm({
  kind,
  batchId,
  people,
  today,
}: {
  kind: PlaceKind;
  batchId: string;
  /** `detail` says which batches they are in already. */
  people: (Option & { detail?: string })[];
  today: string;
}) {
  const [state, action, pending] = useActionState(
    addPlacesAction.bind(null, kind, batchId),
    start({ startsOn: today }),
  );
  const chosen = state.values.person?.split(" ") ?? [];
  return (
    <form action={action} className={FORM}>
      <fieldset aria-describedby="person-error">
        <legend className="font-semibold">
          {kind === "teacher" ? "Teachers" : "Students"}
        </legend>
        <RowList>
          {people.map((person) => (
            <li key={person.id}>
              <label className="flex min-h-tap items-center gap-12 py-8">
                <input
                  type="checkbox"
                  name="person"
                  value={person.id}
                  defaultChecked={chosen.includes(person.id)}
                  className="size-24 flex-none accent-brand"
                />
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  {person.name}
                  {person.detail && (
                    <span className="block text-ink-muted">
                      {person.detail}
                    </span>
                  )}
                </span>
              </label>
            </li>
          ))}
        </RowList>
        <p id="person-error" className="pt-8 text-error empty:hidden">
          {state.errors.person}
        </p>
      </fieldset>
      <DateFields {...state} />
      <FormError>{state.errors.form}</FormError>
      <div>
        <Button type="submit" wide pending={pending && "Adding"}>
          Add to the batch
        </Button>
      </div>
    </form>
  );
}

export function PlaceDatesForm({
  kind,
  id,
  batchId,
  startsOn,
  lastDay,
}: {
  kind: PlaceKind;
  id: string;
  batchId: string;
  startsOn: string;
  lastDay: string;
}) {
  const [state, action, pending] = useActionState(
    changeDatesAction.bind(null, kind, id, batchId),
    start({ startsOn, lastDay }),
  );
  return (
    <form action={action} className={FORM}>
      <DateFields {...state} />
      <FormError>{state.errors.form}</FormError>
      <div>
        <Button
          type="submit"
          variant="secondary"
          wide
          pending={pending && "Saving"}
        >
          Save dates
        </Button>
      </div>
    </form>
  );
}

export function MoveForm({ id, batches }: { id: string; batches: Option[] }) {
  const [{ errors, values }, action, pending] = useActionState(
    moveAction.bind(null, id),
    start(),
  );
  return (
    <form action={action} className={FORM}>
      <p>
        They leave this batch today and start in the other one today. Their time
        in this batch stays in the history.
      </p>
      <Select
        key={values.batch}
        label="Move to"
        name="batch"
        defaultValue={values.batch}
        error={errors.batch}
      >
        <option value="">Choose a batch</option>
        {batches.map((batch) => (
          <option key={batch.id} value={batch.id}>
            {batch.name}
          </option>
        ))}
      </Select>
      <FormError>{errors.form ?? errors.person}</FormError>
      <div>
        <Button type="submit" wide pending={pending && "Moving"}>
          Move student
        </Button>
      </div>
    </form>
  );
}

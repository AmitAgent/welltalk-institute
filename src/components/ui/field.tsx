import { useId, type ComponentProps, type ReactNode } from "react";

type FieldProps = {
  label: string;
  hint?: string;
  /** What to do, in words. The colour alone never carries the message. */
  error?: string;
  /** Written beside the label. Fields are required unless they say so. */
  optional?: boolean;
  /** Only for a field in a list whose row already says it. Screen readers still hear the label. */
  hideLabel?: boolean;
};

const CONTROL =
  "w-full rounded-control drawn-line bg-surface px-12 text-16 text-ink placeholder:text-ink-muted [&[type=file]]:py-12 disabled:bg-line disabled:text-ink-muted";
const border = (error?: string) =>
  error ? "border-error" : "border-control-line";

function Frame({
  id,
  label,
  hint,
  error,
  optional,
  hideLabel,
  children,
}: FieldProps & { id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-8">
      <label htmlFor={id} className={hideLabel ? "sr-only" : "font-semibold"}>
        {label}
        {optional && (
          <span className="font-normal text-ink-muted"> (optional)</span>
        )}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="text-ink-muted">
          {hint}
        </p>
      )}
      {children}
      {error && (
        <p id={`${id}-error`} className="text-error">
          {error}
        </p>
      )}
    </div>
  );
}

function wiring(id: string, { hint, error, optional }: FieldProps) {
  const described = [hint && `${id}-hint`, error && `${id}-error`]
    .filter(Boolean)
    .join(" ");
  return {
    id,
    required: !optional,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": described || undefined,
  };
}

type Native<T extends "input" | "textarea" | "select"> = Omit<
  ComponentProps<T>,
  "className" | "id" | "required"
>;

export function TextField({
  label,
  hint,
  error,
  optional,
  ...input
}: FieldProps & Native<"input">) {
  const id = useId();
  const field = { label, hint, error, optional };
  return (
    <Frame id={id} {...field}>
      <input
        {...input}
        {...wiring(id, field)}
        className={`min-h-control ${CONTROL} ${border(error)}`}
      />
    </Frame>
  );
}

export function TextArea({
  label,
  hint,
  error,
  optional,
  rows = 4,
  ...input
}: FieldProps & Native<"textarea">) {
  const id = useId();
  const field = { label, hint, error, optional };
  return (
    <Frame id={id} {...field}>
      <textarea
        {...input}
        {...wiring(id, field)}
        rows={rows}
        className={`py-12 ${CONTROL} ${border(error)}`}
      />
    </Frame>
  );
}

/** The device's own list, which works best on phones. Pass <option> elements. */
export function Select({
  label,
  hint,
  error,
  optional,
  hideLabel,
  children,
  ...input
}: FieldProps & Native<"select">) {
  const id = useId();
  const field = { label, hint, error, optional, hideLabel };
  return (
    <Frame id={id} {...field}>
      <div className="relative">
        <select
          {...input}
          {...wiring(id, field)}
          className={`min-h-control appearance-none pr-40 ${CONTROL} ${border(error)}`}
        >
          {children}
        </select>
        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          width="16"
          height="16"
          className="pointer-events-none absolute inset-y-0 right-12 my-auto"
        >
          <path
            d="M3 6l5 5 5-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      </div>
    </Frame>
  );
}

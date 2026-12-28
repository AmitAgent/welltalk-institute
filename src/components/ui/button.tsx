"use client";

import type { Route } from "next";
import Link from "next/link";
import { LinkWaiting } from "./link-waiting";
import type { ComponentProps, ReactNode } from "react";

const VARIANTS = {
  primary:
    "border-transparent bg-brand text-surface hover:bg-brand-link aria-disabled:bg-line aria-disabled:text-ink-muted",
  secondary:
    "border-brand bg-surface text-brand hover:bg-brand-soft hover:text-brand-link aria-disabled:border-line aria-disabled:bg-line aria-disabled:text-ink-muted",
  quiet:
    "border-transparent text-ink hover:bg-brand-soft aria-disabled:text-ink-muted",
  /** Asks AI for wording. Dashed, like everything AI writes. */
  ai: "border-dashed border-ink-muted bg-surface text-ink hover:bg-brand-soft aria-disabled:bg-line aria-disabled:text-ink-muted",
};
const SIZES = {
  normal: "min-h-control px-16 text-16",
  large: "min-h-control-large px-24 text-18",
};

type Look = {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  /** Fills the width on phones, for the one main action within thumb reach. */
  wide?: boolean;
};

const look = ({ variant = "primary", size = "normal", wide }: Look) =>
  `inline-flex max-w-full items-center justify-center rounded-control drawn-line text-center font-semibold [overflow-wrap:anywhere] transition-colors aria-disabled:cursor-default ${VARIANTS[variant]} ${SIZES[size]} ${wide ? "w-full tablet:w-auto" : ""}`;

type ButtonProps = Look &
  Omit<ComponentProps<"button">, "className" | "disabled"> & {
    unavailable?: boolean;
    /** Text shown while the action runs, such as "Saving". A second press does nothing. */
    pending?: string | false;
  };

/** Uses aria-disabled rather than disabled, so keyboard focus is not lost while something is saving. */
export function Button({
  variant,
  size,
  wide,
  unavailable,
  pending,
  type = "button",
  onClick,
  children,
  ...rest
}: ButtonProps) {
  const inactive = unavailable || !!pending;
  return (
    <button
      {...rest}
      type={type}
      aria-disabled={inactive || undefined}
      onClick={(event) => {
        if (inactive) event.preventDefault();
        else onClick?.(event);
      }}
      className={look({ variant, size, wide })}
    >
      {pending || children}
    </button>
  );
}

export function ButtonLink<T extends string>({
  href,
  children,
  ...style
}: Look & { href: Route<T>; children: ReactNode }) {
  return (
    <Link href={href} prefetch={false} className={look(style)}>
      {children}
      <LinkWaiting />
    </Link>
  );
}

/* A page is not fetched before it is asked for: a list of 20 links was 20 extra requests on a slow phone. The menu does
   fetch its pages, because one of them is nearly always next. */
/** A text link that takes one line of space but is 44 px tall to tap, for lists and headings. */
export function TextLink<T extends string>({
  href,
  children,
}: {
  href: Route<T>;
  children: ReactNode;
}) {
  return (
    <Link
      href={href}
      prefetch={false}
      className="link -my-[0.625rem] inline-flex min-h-tap items-center py-[0.625rem] font-semibold"
    >
      {children}
      <LinkWaiting />
    </Link>
  );
}

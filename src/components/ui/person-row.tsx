import type { Route } from "next";
import type { ReactNode } from "react";
import { TextLink } from "./button";

export const RowList = ({ children }: { children: ReactNode }) => (
  <ul className="divide-y divide-line border-y border-line">{children}</ul>
);

/** One person in a list. `end` holds a badge, a date or one action. */
export function PersonRow<T extends string>({
  name,
  detail,
  href,
  end,
}: {
  name: string;
  detail?: string;
  href?: Route<T>;
  end?: ReactNode;
}) {
  return (
    <li className="flex min-h-tap items-center justify-between gap-16 py-12">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        {href ? (
          <TextLink href={href}>{name}</TextLink>
        ) : (
          <strong>{name}</strong>
        )}
        {detail && <p className="text-ink-muted">{detail}</p>}
      </div>
      {end && <div className="max-w-[60%] flex-none">{end}</div>}
    </li>
  );
}

import type { ReactNode } from "react";
import { Logo } from "./app-shell";

/** For pages outside the app shell: start, not found, error, and sign-in later. */
export const PlainPage = ({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) => (
  <main className="mx-auto flex min-h-dvh max-w-[32rem] flex-col items-start justify-center gap-16 px-16 py-40">
    <Logo />
    <h1 className="text-32">{title}</h1>
    {children}
  </main>
);

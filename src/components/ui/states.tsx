"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button } from "./button";

export const Skeleton = ({ lines = 3 }: { lines?: number }) => (
  <div aria-hidden="true" className="flex flex-col gap-12">
    {Array.from({ length: lines }, (_, index) => (
      <div
        key={index}
        className="h-24 animate-wait rounded-control bg-line last:w-1/2"
      />
    ))}
  </div>
);

/** Shows the shape of the page while it loads, and says so in words when the network is slow. */
export function Loading({
  label = "Loading",
  lines,
  slowAfterMs = 4_000,
  onRetry,
}: {
  label?: string;
  lines?: number;
  slowAfterMs?: number;
  onRetry?: () => void;
}) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), slowAfterMs);
    return () => clearTimeout(timer);
  }, [slowAfterMs]);
  return (
    <div className="flex flex-col gap-16">
      <div role="status">
        {slow ? (
          <p>
            <strong>Still loading</strong>
            <br />
            The connection is slow. You can keep waiting.
          </p>
        ) : (
          <span className="sr-only">{label}</span>
        )}
      </div>
      <Skeleton lines={lines} />
      {slow && onRetry && (
        <div>
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        </div>
      )}
    </div>
  );
}

function Message({
  title,
  children,
  action,
  role,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
  role?: "alert";
}) {
  return (
    <div
      role={role}
      className="flex flex-col items-start gap-12 rounded-panel border border-line bg-paper p-16"
    >
      <div>
        <strong>{title}</strong>
        <div>{children}</div>
      </div>
      {action}
    </div>
  );
}

/** Nothing here yet: say what will appear and how to start. */
export const EmptyState = (props: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) => <Message {...props} />;

/** Something failed: say what is safe and what to do next. Not coloured, because amber is for form errors only. */
export const ErrorState = ({
  title,
  children,
  onRetry,
}: {
  title: string;
  children: ReactNode;
  onRetry?: () => void;
}) => (
  <Message
    role="alert"
    title={title}
    action={
      onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )
    }
  >
    {children}
  </Message>
);

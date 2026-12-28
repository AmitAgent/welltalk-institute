"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

type Toast = { id: number; text: string; stays: boolean };
type ShowToast = (text: string, options?: { stays?: boolean }) => void;

const ToastContext = createContext<ShowToast | null>(null);
const VISIBLE_MS = 6_000;

/**
 * A short confirmation, such as "Note saved". It leaves by itself unless someone is reading it with the pointer or
 * keyboard. Pass `stays` when the person must act on it. Never the only place a problem is shown.
 */
export function useToast(): ShowToast {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast needs ToastProvider above it.");
  return show;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const [held, setHeld] = useState(false);
  const nextId = useRef(0);

  const show = useCallback<ShowToast>((text, options) => {
    setHeld(false);
    setToast({ id: nextId.current++, text, stays: options?.stays ?? false });
  }, []);

  useEffect(() => {
    if (!toast || toast.stays || held) return;
    const timer = setTimeout(() => setToast(null), VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [toast, held]);

  return (
    <ToastContext value={show}>
      {children}
      {/* Always present, so screen readers notice when text arrives. Sits above the phone's bottom bar. */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-10 flex justify-center px-16 tablet:bottom-24"
      >
        {toast && (
          <div
            key={toast.id}
            onMouseEnter={() => setHeld(true)}
            onMouseLeave={() => setHeld(false)}
            onFocus={() => setHeld(true)}
            onBlur={() => setHeld(false)}
            className="pointer-events-auto flex animate-appear items-center gap-16 rounded-panel bg-ink pl-16 text-surface"
          >
            <span className="py-12">{toast.text}</span>
            <button
              type="button"
              onClick={() => {
                setHeld(false);
                setToast(null);
              }}
              className="min-h-control rounded-panel px-16 font-semibold underline -outline-offset-4 focus-visible:outline-surface"
            >
              Close
            </button>
          </div>
        )}
      </div>
    </ToastContext>
  );
}

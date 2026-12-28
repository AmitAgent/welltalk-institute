"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { LinkWaiting } from "@/components/ui/link-waiting";
import { currentItem, splitForBar, type MenuItem } from "./menu";

const MENU_LINK =
  "flex min-h-tap items-center rounded-control px-12 py-8 transition-colors hover:bg-brand-soft aria-[current=page]:bg-brand aria-[current=page]:font-semibold aria-[current=page]:text-surface";
const BAR_ITEM =
  "flex min-h-control w-full items-center justify-center rounded-control px-4 text-center text-16 transition-colors hover:bg-brand-soft";
const BAR_CURRENT = "bg-brand-soft font-semibold text-brand-link";

export function SideMenu({ menu }: { menu: MenuItem[] }) {
  const current = currentItem(menu, usePathname());
  return (
    <ul className="flex flex-col gap-4">
      {menu.map((item) => (
        <li key={item.href}>
          <Link
            href={item.href}
            aria-current={item === current ? "page" : undefined}
            className={MENU_LINK}
          >
            {item.label}
            <LinkWaiting />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function BottomBar({ menu }: { menu: MenuItem[] }) {
  const current = currentItem(menu, usePathname());
  const { bar, more } = splitForBar(menu);
  const sheet = useRef<HTMLDialogElement>(null);
  const inMore = !!current && more.includes(current);
  return (
    <nav
      aria-label="Main"
      className="sticky bottom-0 border-t border-line bg-surface px-12 pt-8 pb-[calc(0.5rem+env(safe-area-inset-bottom))] tablet:hidden"
    >
      <ul className="grid auto-cols-fr grid-flow-col gap-4">
        {bar.map((item) => (
          <li key={item.href}>
            <Link
              href={item.href}
              aria-current={item === current ? "page" : undefined}
              className={`${BAR_ITEM} ${item === current ? BAR_CURRENT : ""}`}
            >
              {item.short ?? item.label}
              <LinkWaiting />
            </Link>
          </li>
        ))}
        {more.length > 0 && (
          <li>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => sheet.current?.showModal()}
              className={`${BAR_ITEM} ${inMore ? BAR_CURRENT : ""}`}
            >
              More
            </button>
          </li>
        )}
      </ul>
      {more.length > 0 && (
        <dialog
          ref={sheet}
          aria-label="More pages"
          className="mx-0 mt-auto mb-0 w-full max-w-none rounded-t-panel bg-surface p-16 pb-[calc(1rem+env(safe-area-inset-bottom))] text-ink backdrop:bg-ink/50 open:animate-appear"
        >
          <ul className="flex flex-col gap-4">
            {more.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={item === current ? "page" : undefined}
                  onClick={() => sheet.current?.close()}
                  className={MENU_LINK}
                >
                  {item.label}
                  <LinkWaiting />
                </Link>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => sheet.current?.close()}
            className="mt-8 min-h-control w-full rounded-control font-semibold hover:bg-brand-soft"
          >
            Close
          </button>
        </dialog>
      )}
    </nav>
  );
}

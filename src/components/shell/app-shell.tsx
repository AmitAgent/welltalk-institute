import Image from "next/image";
import type { ReactNode } from "react";
import logo from "./logo.png";
import type { MenuItem } from "./menu";
import { BottomBar, SideMenu } from "./navigation";

/** Made from docs/design/welltalk-logo.png at three times the shown width, for sharp screens. */
export const Logo = () => (
  <Image
    src={logo}
    alt="WellTalk, Institute of English Language"
    width={150}
    priority
  />
);

/** Side menu from tablet width up, bottom bar on phones. The caller passes the menu for the person's role. */
export function AppShell({
  menu,
  menuNote,
  children,
}: {
  menu: MenuItem[];
  /** Small text at the foot of the side menu. */
  menuNote?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col tablet:flex-row">
      <a
        href="#main"
        className="link fixed top-8 left-8 z-10 -translate-y-[200%] rounded-control bg-surface px-16 py-12 font-semibold focus:translate-y-0"
      >
        Skip to the page
      </a>
      <nav
        aria-label="Main"
        className="sticky top-0 hidden h-dvh w-menu flex-none flex-col gap-24 overflow-y-auto border-r border-line bg-surface px-16 py-24 tablet:flex"
      >
        <div className="px-8">
          <Logo />
        </div>
        <SideMenu menu={menu} />
        {menuNote && (
          <p className="mt-auto px-12 text-14 text-ink-muted">{menuNote}</p>
        )}
      </nav>
      <main id="main" tabIndex={-1} className="min-w-0 flex-1 outline-none">
        {children}
      </main>
      <BottomBar menu={menu} />
    </div>
  );
}

/** Red on phones, plain on larger screens. Each page has one, and it holds the only h1. */
export function PageHeader({
  title,
  before,
  after,
  context,
  action,
  actionAfterMain,
}: {
  title: string;
  before?: string;
  after?: string;
  /** Right side of the phone's top line, such as the batch. */
  context?: string;
  /** On phones it sits directly under the red header, so use an outline button. */
  action?: ReactNode;
  /** Hides the action on phones. The page shows it again below its main task. */
  actionAfterMain?: boolean;
}) {
  return (
    <header className="flex flex-col tablet:flex-row tablet:flex-wrap tablet:items-end tablet:justify-between tablet:gap-16 tablet:px-24 tablet:pt-40 desktop:px-40">
      <div className="flex flex-col gap-12 bg-brand px-16 py-24 text-surface tablet:gap-4 tablet:bg-transparent tablet:p-0 tablet:text-ink">
        <div className="flex items-baseline justify-between gap-16 tablet:hidden">
          <span className="font-heading text-22 font-bold">WellTalk</span>
          {context && <span>{context}</span>}
        </div>
        {before && <p className="tablet:text-ink-muted">{before}</p>}
        <h1 className="text-32 [overflow-wrap:anywhere] tablet:text-40">
          {title}
        </h1>
        {after && <p className="tablet:text-ink-muted">{after}</p>}
      </div>
      {action && (
        <div
          className={`px-16 pt-24 tablet:block tablet:flex-none tablet:p-0 ${actionAfterMain ? "hidden" : ""}`}
        >
          {action}
        </div>
      )}
    </header>
  );
}

export const PageBody = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col gap-40 px-16 py-24 tablet:px-24 tablet:py-40 desktop:px-40">
    {children}
  </div>
);

export const Section = ({
  title,
  end,
  children,
}: {
  title: string;
  end?: ReactNode;
  children: ReactNode;
}) => (
  <section className="flex min-w-0 flex-col gap-12">
    <div className="flex flex-wrap items-baseline justify-between gap-x-16 gap-y-4">
      <h2 className="max-w-full min-w-0 text-22">{title}</h2>
      {end}
    </div>
    {children}
  </section>
);

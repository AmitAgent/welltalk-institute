import type { Route } from "next";

/**
 * `Route` is generated from the pages in src/app, so a menu item for a page that does not exist fails the type check.
 */
export type MenuItem = {
  href: Route;
  label: string;
  /** For the phone's bottom bar, when the label is too long. */
  short?: string;
};

/** The deepest item that holds the page, so "/students/5" marks "/students" and not "/". */
export function currentItem(menu: MenuItem[], path: string) {
  return menu
    .filter(({ href }) => path === href || path.startsWith(`${href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/** Four fit the bar. With more, the fourth place becomes "More". */
export const splitForBar = (menu: MenuItem[]) =>
  menu.length <= 4
    ? { bar: menu, more: [] }
    : { bar: menu.slice(0, 3), more: menu.slice(3) };

import type { Route } from "next";
import type { MenuItem } from "@/components/shell/menu";
import { can, type Access } from "@/modules/access";

const HOMES = [
  ["home.director", "/director", "Overview", "Director"],
  ["home.teacher", "/teacher", "Today", "Teacher"],
  ["home.student", "/student", "Home", "Student"],
] as const satisfies [string, Route, string, string][];

/**
 * One menu for everything a person may do. Someone with several roles sees each home by role name and needs no switch,
 * because all their permissions always apply.
 */
export function menuFor(access: Access): MenuItem[] {
  const homes = HOMES.filter(([permission]) => can(access, permission));
  const items: MenuItem[] = homes.map(([, href, label, role]) =>
    homes.length === 1
      ? { href, label }
      : { href, label: `${role} home`, short: role },
  );
  // After the Director's home, which is always the first.
  if (can(access, "people.read"))
    items.splice(
      1,
      0,
      { href: "/batches", label: "Batches" },
      { href: "/people", label: "People" },
    );
  // After the teacher's home.
  if (can(access, "activities.manage"))
    items.splice(
      items.findIndex((item) => item.href === "/teacher") + 1,
      0,
      { href: "/activities", label: "Activities" },
      { href: "/resources", label: "Material" },
      { href: "/quizzes", label: "Quizzes" },
      { href: "/practice", label: "Practice" },
    );
  // After the student's home.
  const mine = (label: string) =>
    homes.length === 1 ? label : `My ${label.toLowerCase()}`;
  if (can(access, "resources.read_published"))
    items.push(
      { href: "/learn", label: mine("Material") },
      { href: "/my-quizzes", label: mine("Quizzes") },
      { href: "/my-practice", label: mine("Practice") },
      { href: "/growth", label: "My growth" },
    );
  if (can(access, "announcements.read"))
    items.push({ href: "/announcements", label: "Announcements" });
  if (can(access, "activity.read"))
    items.push({ href: "/activity", label: "Activity log" });
  return [...items, { href: "/account", label: "Account" }];
}

/** The first of a person's homes: Director, then teacher, then student. */
export const homeOf = (access: Access): Route =>
  HOMES.find(([permission]) => can(access, permission))?.[1] ?? "/account";

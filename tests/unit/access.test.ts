import { expect, it } from "vitest";
import { homeOf, menuFor } from "@/app/menu";
import type { Role } from "@/db/schema";
import { buildAccess, can, requirePermission } from "@/modules/access";

const access = (roles: Role[], twoFactorEnabled = true) =>
  buildAccess({
    tenantId: "t",
    userId: "u",
    membershipId: "m",
    name: "Sample Person",
    email: "sample@example.com",
    roles,
    twoFactorEnabled,
  });
const labels = (roles: Role[]) => menuFor(access(roles)).map((i) => i.label);

it("each role has its own home and only the pages it may open", () => {
  expect(homeOf(access(["director"]))).toBe("/director");
  expect(homeOf(access(["teacher"]))).toBe("/teacher");
  expect(homeOf(access(["student"]))).toBe("/student");
  expect(labels(["director"])).toEqual([
    "Overview",
    "Batches",
    "People",
    "Announcements",
    "Activity log",
    "Account",
  ]);
  expect(labels(["teacher"])).toEqual([
    "Today",
    "Activities",
    "Material",
    "Quizzes",
    "Practice",
    "Announcements",
    "Account",
  ]);
  expect(labels(["student"])).toEqual([
    "Home",
    "Material",
    "Quizzes",
    "Practice",
    "My growth",
    "Announcements",
    "Account",
  ]);
});

it("several roles add up", () => {
  expect(labels(["director", "teacher"])).toEqual([
    "Director home",
    "Batches",
    "People",
    "Teacher home",
    "Activities",
    "Material",
    "Quizzes",
    "Practice",
    "Announcements",
    "Activity log",
    "Account",
  ]);
  const both = access(["teacher", "student"]);
  expect(can(both, "home.teacher") && can(both, "home.student")).toBe(true);
  expect(can(both, "people.read")).toBe(false);
  expect(() => requirePermission(both, "people.read")).toThrow("forbidden");
});

it("a Director without two-factor may do nothing, not even as a teacher", () => {
  const waiting = access(["director", "teacher"], false);
  expect(waiting.needsTwoFactor).toBe(true);
  expect([...waiting.permissions]).toEqual([]);
  expect(can(access(["teacher"], false), "home.teacher")).toBe(true);
});

import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Page } from "@playwright/test";
import { and, eq } from "drizzle-orm";
import { getDatabase } from "@/db";
import { membershipRoles, type Role } from "@/db/schema";
import { buildAccess, type Access } from "@/modules/access";
import { resolveAccess } from "@/modules/access/resolve";
import { confirmTwoFactor, startTwoFactor } from "@/modules/identity/account";
import { getAuth } from "@/modules/identity/auth";
import { redeemLink } from "@/modules/identity/links";
import { today } from "@/lib/today";
import { createActivity, setActivityStatus } from "@/modules/activities";
import { readNotes, saveNote } from "@/modules/evaluations/notes";
import { addPlaces, createBatch, createCourse } from "@/modules/batches";
import { createPerson } from "@/modules/people";
import {
  approveVersion,
  createResource,
  publish,
  readResource,
  saveSection,
  stateOf,
} from "@/modules/resources";
import { takePicture } from "../../scripts/lib/picture";
import { totpFrom } from "../totp";
import { SETTINGS } from "./settings";

export { expect };
export const PASSWORD = "a long sample password";
/** Details of a student who may sign in without anyone's consent. */
export const ADULT = { phone: "0000000000", dateOfBirth: "1990-05-17" };
export const newEmail = () => `${randomUUID()}@example.com`;

/** Each test has its own address, as if every test were on its own Wi-Fi. */
export const test = base.extend({
  extraHTTPHeaders: async ({}, provide) => {
    await provide({ "x-client-ip": randomUUID() });
  },
  // Something the security headers block would be a page that half works.
  page: async ({ page }, provide) => {
    const blocked: string[] = [];
    page.on("console", (message) => {
      if (/content security policy/i.test(message.text()))
        blocked.push(message.text());
    });
    await provide(page);
    expect(blocked).toEqual([]);
  },
});
const from = (cookie = "") =>
  new Headers({ "x-client-ip": randomUUID(), cookie });

export const tenantId = SETTINGS.INSTITUTE_ID;

/** Acts as the Director from global-setup.ts, through the same services the pages use. */
export async function setupDirector(): Promise<Access> {
  const [row] = await getDatabase().withTenant(tenantId, ({ tx }) =>
    tx
      .select()
      .from(membershipRoles)
      .where(
        and(
          eq(membershipRoles.tenantId, tenantId),
          eq(membershipRoles.role, "director"),
        ),
      )
      .orderBy(membershipRoles.createdAt)
      .limit(1),
  );
  return buildAccess({
    tenantId,
    membershipId: row!.membershipId,
    userId: randomUUID(),
    name: "Sample Setup Director",
    email: "setup@example.com",
    roles: ["director"],
    twoFactorEnabled: true,
  });
}

export async function invite(roles: Role[], name = "Sample Person") {
  const email = newEmail();
  const { id, link } = await createPerson(await setupDirector(), {
    name,
    email,
    roles,
    ...ADULT,
  });
  return { id, name, email, url: link!.url };
}

/** Under 18, with an email and a parent, and no consent yet. Returns the id. */
export async function addChild(name: string) {
  const { id } = await createPerson(await setupDirector(), {
    name,
    email: newEmail(),
    roles: ["student"],
    phone: "0000000003",
    dateOfBirth: `${new Date().getUTCFullYear() - 15}-01-31`,
    guardianName: "Sample Parent",
    guardianPhone: "0000000004",
  });
  return id;
}

export async function addBatch(
  name: string,
  teachers: string[],
  students: string[],
) {
  const director = await setupDirector();
  const courseId = await createCourse(director, { name: "Sample Course" });
  const batchId = await createBatch(director, {
    courseId,
    name,
    startsOn: "",
    endsOn: "",
  });
  for (const [kind, personIds] of [
    ["teacher", teachers],
    ["student", students],
  ] as const)
    if (personIds.length > 0)
      await addPlaces(director, kind, {
        batchId,
        personIds: [...personIds],
        startsOn: today(),
        lastDay: "",
      });
  return batchId;
}

/** Acts as this teacher through the service. */
export const accessOf = (person: { id: string; name: string }, role: Role) =>
  buildAccess({
    tenantId,
    membershipId: person.id,
    userId: randomUUID(),
    name: person.name,
    email: "sample@example.com",
    roles: [role],
    twoFactorEnabled: true,
  });

export const addActivity = (
  teacher: { id: string; name: string },
  batchId: string,
  title: string,
  mode: "individual" | "group" = "individual",
) =>
  createActivity(accessOf(teacher, "teacher"), batchId, {
    title,
    type: "Debate",
    heldOn: today(),
    instructions: "",
    mode,
    criteria: "",
    maxMark: "10",
  });

/** Starts the activity if needed and saves a finished note about this student or group. Returns the evaluation's id. */
export async function addNote(
  teacher: { id: string; name: string },
  activityId: string,
  about: string,
  note: string,
  mark: number | null = null,
) {
  const access = accessOf(teacher, "teacher");
  await setActivityStatus(access, activityId, "in_progress").catch(() => {});
  const target = (await readNotes(access, activityId)).targets.find(
    (t) => t.name === about,
  )!;
  const result = await saveNote(
    access,
    { activityId, kind: target.kind, targetId: target.id },
    { note, tags: [], mark },
    { base: target.saved.revision, finish: true },
  );
  if (!result.ok) throw new Error("The note was not saved.");
  return result.saved.evaluationId!;
}

/** Published for the batch: one section with these items. Returns the id. */
export async function addMaterial(
  teacher: { id: string; name: string },
  batchId: string,
  title: string,
  items: { text: string; more: string }[],
) {
  const access = accessOf(teacher, "teacher");
  const id = await createResource(access, batchId, {
    title,
    level: "",
    description: "",
  });
  await saveSection(access, id, {
    key: null,
    rev: 0,
    kind: "vocabulary",
    title: "Words",
    items,
  });
  const { versions } = await readResource(access, id);
  await approveVersion(access, id, stateOf(versions[0]!.sections));
  await publish(access, id, { withFile: false });
  return id;
}

export type Login = {
  id: string;
  name: string;
  email: string;
  /** Set for a Director, whose two-factor is already on. */
  uri?: string;
};

/** Someone who has accepted their invitation, with two-factor on when they are a Director. */
export async function addPerson(
  roles: Role[],
  name = "Sample Person",
): Promise<Login> {
  const { id, email, url } = await invite(roles, name);
  const token = new URL(url).hash.slice(1);
  expect(await redeemLink("invitation", token, PASSWORD, from())).toMatchObject(
    { ok: true },
  );
  if (!roles.includes("director")) return { id, name, email };

  const { headers } = await getAuth().api.signInEmail({
    body: { email, password: PASSWORD },
    headers: from(),
    returnHeaders: true,
  });
  const cookie = headers.getSetCookie().join("; ");
  const access = (await resolveAccess(from(cookie)))!;
  const start = await startTwoFactor(access, PASSWORD, from(cookie));
  if (!start.ok) throw new Error(start.why);
  expect(
    await confirmTwoFactor(access, totpFrom(start.uri), from(cookie)),
  ).toEqual({ ok: true });
  return { id, name, email, uri: start.uri };
}

export async function fillSignIn(page: Page, email: string, password: string) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function signInAs(page: Page, { email, uri }: Login) {
  await fillSignIn(page, email, PASSWORD);
  if (uri) {
    await page.waitForURL("**/sign-in/code");
    await page.getByLabel("6-digit code").fill(totpFrom(uri));
    await page.getByRole("button", { name: "Continue" }).click();
  }
  await page.waitForURL(/\/(director|teacher|student)$/);
}

/** No sideways scroll, no accessibility fault, and everything that can be pressed is large enough. */
export async function checkScreen(page: Page) {
  // After an action, Next.js draws the title a moment after the page. It must come back.
  await expect(page).toHaveTitle(/WellTalk/);
  // A colour read halfway through a transition would be wrong.
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.allSettled(
      document
        .getAnimations()
        .filter((a) => a.effect?.getTiming().iterations !== Infinity)
        .map((a) => a.finished),
    );
  });
  const widths = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    screen: document.documentElement.clientWidth,
    // Which one it is, or the number alone says nothing.
    wide: [...document.querySelectorAll("body *")]
      .filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
      .map((e) => e.outerHTML.slice(0, 160))
      .slice(-3),
  }));
  expect(
    widths.content,
    `${page.url()}\n${widths.wide.join("\n")}`,
  ).toBeLessThanOrEqual(widths.screen);
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map((v) => [v.id, v.nodes.map((n) => n.html).slice(0, 3)]),
  ).toEqual([]);
  const small = await page
    .locator(
      "button:visible, a:visible, label:has(input[type=checkbox], input[type=radio]):visible, input:not([type=checkbox], label input[type=radio]):visible",
    )
    .evaluateAll((elements) =>
      elements
        .filter((e) => e.getBoundingClientRect().height < 44)
        .map((e) => e.outerHTML.slice(0, 120)),
    );
  expect(small).toEqual([]);
}

const PICTURES = process.env.SCREENSHOTS;
/** Checks a screen and, for `npm run screenshots:app`, saves its picture on phone and desktop. */
export async function screen(page: Page, name: string) {
  await checkScreen(page);
  const width = page.viewportSize()!.width;
  if (!PICTURES || width === 820) return;
  await takePicture(page, {
    path: `${PICTURES}/${name}-${width === 390 ? "phone" : "desktop"}.png`,
    fullPage: true,
  });
}

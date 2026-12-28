import { createHash, randomUUID } from "node:crypto";
import type { BrowserContext, Page, Request } from "@playwright/test";
import { desc, eq } from "drizzle-orm";
import { getDatabase } from "@/db";
import { accessLinks, auditLogs, memberships, sessions } from "@/db/schema";
import { LIMITS } from "@/modules/identity/limits";
import { readPerson, removeAccess } from "@/modules/people";
import { createInstitute } from "../db/world";
import { ownerUrl } from "./settings";
import {
  addPerson,
  expect,
  fillSignIn,
  invite,
  PASSWORD,
  setupDirector,
  signInAs,
  tenantId,
  test,
} from "./world";

// Rules on the server do not depend on the screen size, so playwright.config.ts runs this file once.

const HOMES = {
  director: "/director",
  teacher: "/teacher",
  student: "/student",
};

test("the app and these tests use the restricted database role", async () => {
  expect(await getDatabase().isRestricted()).toBe(true);
});

test("without a sign-in, every page behind it leads to sign in", async ({
  request,
}) => {
  for (const path of [
    ...Object.values(HOMES),
    "/",
    "/people",
    "/people/new",
    `/people/${randomUUID()}`,
    "/account",
    "/two-factor",
  ]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers().location, path).toBe("/sign-in");
  }
});

test("the sign-in library's own addresses are not reachable", async ({
  request,
}) => {
  for (const path of [
    "/api/auth/sign-in/email",
    "/api/auth/two-factor/disable",
    "/api/auth/get-session",
  ])
    expect((await request.post(path, { data: {} })).status(), path).toBe(404);
});

for (const role of ["teacher", "student"] as const)
  test(`a ${role} gets "not found" for other homes and for People`, async ({
    page,
  }) => {
    const other = await addPerson(["student"], "Sample Private Name");
    await signInAs(page, await addPerson([role]));
    const forbidden = Object.entries(HOMES)
      .filter(([home]) => home !== role)
      .map(([, path]) => path);
    for (const path of [
      ...forbidden,
      "/people",
      "/people/new",
      `/people/${other.id}`,
      `/people/${randomUUID()}`,
    ]) {
      const response = (await page.goto(path))!;
      expect(response.status(), path).toBe(404);
      expect(await response.text(), path).not.toContain("Sample Private Name");
      await expect(
        page.getByRole("heading", { name: "Page not found" }),
      ).toBeVisible();
    }
    expect((await page.goto(HOMES[role]))!.status()).toBe(200);
  });

test("a changed address never shows another institute's person", async ({
  page,
}) => {
  const elsewhere = await createInstitute(ownerUrl());
  await signInAs(page, await addPerson(["director"]));
  for (const id of [elsewhere.membershipId, randomUUID(), "1", "%27"]) {
    const response = await page.goto(`/people/${id}`);
    expect(response!.status(), id).toBe(404);
  }
});

/** Presses a button and returns the exact request the browser sent to the server. */
async function capture(page: Page, name: string): Promise<Request> {
  const sent = page.waitForRequest((r) => !!r.headers()["next-action"]);
  await page.getByRole("button", { name }).click();
  return sent;
}
function withoutCookie(request: Request) {
  const headers = { ...request.headers() };
  delete headers.cookie;
  delete headers["content-length"];
  return headers;
}
/** Sends the same request again with someone else's sign-in, or none. */
async function replay(context: BrowserContext, request: Request, url?: string) {
  return context.request.post(url ?? request.url(), {
    headers: withoutCookie(request),
    data: request.postDataBuffer()!,
    maxRedirects: 0,
  });
}

test("a Director's requests, sent directly by others, change nothing", async ({
  page,
  browser,
}) => {
  const target = await addPerson(["student"]);
  await signInAs(page, await addPerson(["director"]));
  const contexts: Record<string, BrowserContext> = {};
  for (const role of ["teacher", "student"] as const) {
    contexts[role] = await browser.newContext();
    await signInAs(await contexts[role].newPage(), await addPerson([role]));
  }
  contexts.nobody = await browser.newContext();

  /** What these requests would leave behind. Other tests write at the same time, so only this is counted. */
  const written = () =>
    getDatabase().withTenant(tenantId, async ({ tx }) => ({
      entries: await tx.$count(auditLogs, eq(auditLogs.resourceId, target.id)),
      people: await tx.$count(memberships, eq(memberships.name, intruder)),
    }));
  const intruder = `Sample Intruder ${randomUUID()}`;

  await page.goto(`/people/${target.id}`);
  const resetLink = await capture(page, "Make a reset link");
  await expect(page.getByRole("textbox", { name: /Reset link/ })).toBeVisible();
  await page.goto("/people/new");
  await page.getByLabel("Full name").fill(intruder);
  await page.getByLabel("Student").check();
  const addition = await capture(page, "Add person");
  await expect(page.getByText(/is added/)).toBeVisible();
  // Removed by one Director, then given back, so the same request could work again.
  await page.goto(`/people/${target.id}`);
  await page.getByRole("button", { name: "Remove access" }).click();
  const sent = page.waitForRequest((r) => !!r.headers()["next-action"]);
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove access" })
    .click();
  const removal = await sent;
  await page.getByRole("button", { name: "Give access again" }).click();
  await expect(page.getByText("Can sign in")).toBeVisible();

  const before = await written();
  for (const [who, context] of Object.entries(contexts))
    for (const request of [resetLink, addition, removal]) {
      // Also to a page they may open, because the page's own check must not be the only one.
      for (const url of [undefined, "/sign-in"]) {
        const response = await replay(context, request, url);
        const text = await response.text();
        expect(text, who).not.toMatch(/reset-password#|"created"/);
        // Next.js answers 404, a redirect to sign in, or a 200 that carries the 404 for its own code to show.
        const refused =
          response.status() === 404 ||
          response.headers()["x-action-redirect"]?.startsWith("/sign-in") ||
          text.includes("NEXT_HTTP_ERROR_FALLBACK;404");
        expect(refused, `${who} ${url} ${response.status()}`).toBe(true);
      }
    }
  expect(await written()).toEqual(before);
  expect((await readPerson(await setupDirector(), target.id)).status).toBe(
    "active",
  );
  // A Director's own id in the same request: they cannot remove themselves.
  const me = await addPerson(["director"]);
  const own = await browser.newContext();
  await signInAs(await own.newPage(), me);
  const response = await own.request.post(removal.url(), {
    headers: withoutCookie(removal),
    data: removal.postData()!.replaceAll(target.id, me.id),
  });
  expect(await response.text()).toContain("You cannot remove your own access");
  expect((await readPerson(await setupDirector(), me.id)).status).toBe(
    "active",
  );
  await own.close();
  // The check itself works: the Director's own request, sent the same way, is accepted.
  expect((await replay(page.context(), removal)).status()).toBe(200);
  expect((await readPerson(await setupDirector(), target.id)).status).toBe(
    "removed",
  );
  for (const context of Object.values(contexts)) await context.close();
});
test("a request from another website is refused", async ({ page, request }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("someone@example.com");
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  const sent = await capture(page, "Sign in");
  const response = await request.post("/sign-in", {
    headers: { ...sent.headers(), origin: "https://evil.example" },
    data: sent.postDataBuffer()!,
  });
  expect(response.status()).toBeGreaterThanOrEqual(400);
});

test("an invitation that was copied works for one person only", async ({
  page,
  browser,
}) => {
  const { id, url } = await invite(["student"]);
  const context = await browser.newContext();
  const copy = await context.newPage();
  await Promise.all([page.goto(url), copy.goto(url)]);
  await page.getByLabel("New password").fill(PASSWORD);
  await copy.getByLabel("New password").fill("the copier's password");
  await page.getByRole("button", { name: "Save and sign in" }).click();
  await page.waitForURL("**/student");
  await copy.getByRole("button", { name: "Save and sign in" }).click();
  await expect(
    copy.getByRole("heading", { name: "This link was already used" }),
  ).toBeVisible();
  await copy.goto("/");
  await copy.waitForURL("**/sign-in");
  await context.close();
  const [last] = await getDatabase().withTenant(tenantId, ({ tx }) =>
    tx
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.resourceId, id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(1),
  );
  expect(last!.action).toBe("invitation.accepted");
});

test("an invitation stops working after 7 days", async ({ page }) => {
  const { url } = await invite(["student"]);
  const tokenHash = createHash("sha256")
    .update(new URL(url).hash.slice(1))
    .digest("hex");
  await getDatabase().withTenant(tenantId, ({ tx }) =>
    tx
      .update(accessLinks)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(accessLinks.tokenHash, tokenHash)),
  );
  await page.goto(url);
  await expect(
    page.getByRole("heading", { name: "This link has expired" }),
  ).toBeVisible();
});

test("the token in a link is never sent as part of an address", async ({
  page,
}) => {
  const { url } = await invite(["student"]);
  const token = new URL(url).hash.slice(1);
  const addresses: string[] = [];
  page.on("request", (request) =>
    addresses.push(
      request.url().split("#")[0]!,
      request.headers().referer ?? "",
    ),
  );
  await page.goto(url);
  await expect(page.getByLabel("New password")).toBeVisible();
  expect(addresses.join("\n")).not.toContain(token);
});

test("an ended session leads to sign in, and says so", async ({ page }) => {
  const teacher = await addPerson(["teacher"]);
  await signInAs(page, teacher);
  const person = page.context();
  const cookie = (await person.cookies()).find((c) =>
    c.name.endsWith("session_token"),
  )!;
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  const token = decodeURIComponent(cookie.value).split(".")[0]!;
  await getDatabase()
    .logins.update(sessions)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(sessions.token, token));
  await page.goto("/teacher");
  await page.waitForURL("**/sign-in");
  await expect(page.getByText("You have been signed out.")).toBeVisible();
});

test("signing out ends the session on the server too", async ({
  page,
  browser,
}) => {
  await signInAs(page, await addPerson(["student"]));
  const cookies = await page.context().cookies();
  await page.goto("/account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("**/sign-in");
  const thief = await browser.newContext();
  await thief.addCookies(cookies);
  const response = await thief.request.get("/student", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  await thief.close();
});

test("removing access stops the very next request", async ({ page }) => {
  const teacher = await addPerson(["teacher"]);
  await signInAs(page, teacher);
  await removeAccess(await setupDirector(), teacher.id);
  const response = await page.request.get("/teacher", { maxRedirects: 0 });
  expect(response.headers().location).toBe("/sign-in");
  await fillSignIn(page, teacher.email, PASSWORD);
  await expect(page.getByText(/access to WellTalk has ended/)).toBeVisible();
});

test("too many wrong passwords stop one account, not the class on the same Wi-Fi", async ({
  page,
  browser,
}) => {
  const [target, neighbour] = [
    await addPerson(["student"]),
    await addPerson(["student"]),
  ];
  const classroom = { "x-client-ip": randomUUID() };
  await page.setExtraHTTPHeaders(classroom);
  await page.goto("/sign-in");
  for (let n = 0; n < LIMITS.account; n++) {
    await page.getByLabel("Email").fill(target.email);
    await page.getByLabel("Password", { exact: true }).fill(`wrong ${n}`);
    const answer = page.waitForResponse((r) => r.request().method() === "POST");
    await page.getByRole("button", { name: "Sign in" }).click();
    await (await answer).finished();
    await expect(page.getByText(/do not match/)).toBeVisible();
  }
  await fillSignIn(page, target.email, PASSWORD);
  await expect(page.getByText(/Too many tries/)).toBeVisible();

  const context = await browser.newContext({ extraHTTPHeaders: classroom });
  await signInAs(await context.newPage(), neighbour);
  await context.close();
});

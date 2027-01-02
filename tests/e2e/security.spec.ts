import { createHash, randomUUID } from "node:crypto";
import type { BrowserContext, Page, Request } from "@playwright/test";
import { desc, eq } from "drizzle-orm";
import { getDatabase } from "@/db";
import {
  accessLinks,
  auditLogs,
  memberships,
  sessions,
  studentProfiles,
} from "@/db/schema";
import { LIMITS } from "@/modules/identity/limits";
import { readPerson, removeAccess } from "@/modules/people";
import { setActivityStatus } from "@/modules/activities";
import {
  approveAndShare,
  readEvaluation,
} from "@/modules/evaluations/feedback";
import { createInstitute } from "../db/world";
import { ownerUrl } from "./settings";
import {
  accessOf,
  addActivity,
  addBatch,
  addChild,
  addNote,
  addPerson,
  expect,
  fillSignIn,
  invite,
  newEmail,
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
    "/people/import",
    `/people/${randomUUID()}`,
    `/people/${randomUUID()}/edit`,
    `/people/${randomUUID()}/consent`,
    "/batches",
    `/batches/${randomUUID()}`,
    `/teacher/batches/${randomUUID()}`,
    `/teacher/students/${randomUUID()}`,
    `/student/feedback/${randomUUID()}`,
    "/activity",
    "/activities",
    "/activities/new",
    `/activities/${randomUUID()}`,
    `/activities/${randomUUID()}/people`,
    `/activities/${randomUUID()}/notes`,
    `/activities/${randomUUID()}/feedback/${randomUUID()}`,
    "/account",
    "/two-factor",
  ]) {
    const response = await request.get(path, { maxRedirects: 0 });
    expect(response.status(), path).toBe(307);
    expect(response.headers().location, path).toBe("/sign-in");
  }
});

test("a feedback link leads to sign in and back, and to no other address", async ({
  page,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  const batchId = await addBatch("Sample", [teacher.id], [student.id]);
  const activityId = await addActivity(teacher, batchId, "Sample talk");
  const id = await addNote(teacher, activityId, student.name, "Private words");
  const path = `/student/feedback/${id}`;
  const link = `/feedback/${id}`;
  const words = { didWell: "Shared words", workOn: "", nextStep: "" };
  const access = accessOf(teacher, "teacher");
  const send = { ...words, reason: "", basedOn: null, seen: 0 };

  // Not shared yet: the right student, with the right address, still finds nothing.
  await signInAs(page, student);
  expect((await page.goto(path))!.status()).toBe(404);
  await approveAndShare(access, id, send);
  await page.goto(path);
  await expect(page.getByText("Shared words")).toBeVisible();
  expect(await page.content()).not.toContain("Private words");

  await page.context().clearCookies();
  await page.goto(link);
  await page.waitForURL(`**/sign-in?next=${link}`);
  expect(await page.content()).not.toContain("Shared words");
  await page.goto("/sign-in?next=https://evil.example/");
  await page.getByLabel("Email").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/student");
});

test("a student under 18 loses sight of feedback when consent is missing", async ({
  page,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  const batchId = await addBatch("Sample", [teacher.id], [student.id]);
  const activityId = await addActivity(teacher, batchId, "Sample talk");
  const id = await addNote(teacher, activityId, student.name, "Private words");
  await approveAndShare(accessOf(teacher, "teacher"), id, {
    didWell: "Shared words",
    workOn: "",
    nextStep: "",
    reason: "",
    basedOn: null,
    seen: 0,
  });
  await signInAs(page, student);
  await page.goto(`/student/feedback/${id}`);
  await expect(page.getByText("Shared words")).toBeVisible();
  // The birth date turns out to be another one, and nobody has given consent.
  await getDatabase().withTenant(tenantId, ({ tx }) =>
    tx
      .update(studentProfiles)
      .set({ dateOfBirth: `${new Date().getUTCFullYear() - 15}-01-31` })
      .where(eq(studentProfiles.membershipId, student.id)),
  );
  await page.goto(`/feedback/${id}`);
  await page.waitForURL("**/sign-in?next=**");
  await page.getByLabel("Email").fill(student.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText(/You cannot sign in yet/)).toBeVisible();
  expect(await page.content()).not.toContain("Shared words");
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
    const owner = await addPerson(["teacher"], "Sample Private Name");
    const batchId = await addBatch(
      "Sample Private Name",
      [owner.id],
      [other.id],
    );
    const activityId = await addActivity(owner, batchId, "Sample Private Name");
    const evaluationId = await addNote(
      owner,
      activityId,
      other.name,
      "Sample Private Name",
    );
    await signInAs(page, await addPerson([role]));
    const forbidden = Object.entries(HOMES)
      .filter(([home]) => home !== role)
      .map(([, path]) => path);
    for (const path of [
      ...forbidden,
      "/people",
      "/people/new",
      "/people/import",
      `/people/${other.id}`,
      `/people/${other.id}/edit`,
      `/people/${other.id}/consent`,
      "/batches",
      "/batches/new",
      "/batches/courses/new",
      `/batches/${batchId}`,
      `/batches/${batchId}/edit`,
      `/batches/${batchId}/students/new`,
      `/teacher/batches/${batchId}`,
      `/teacher/students/${other.id}`,
      `/student/feedback/${evaluationId}`,
      "/activity",
      `/activities/${activityId}`,
      `/activities/${activityId}/edit`,
      `/activities/${activityId}/people`,
      `/activities/${activityId}/notes`,
      `/activities/${activityId}/feedback/${evaluationId}`,
      `/activities/new?from=${activityId}`,
      ...(role === "student" ? ["/activities", "/activities/new"] : []),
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
  for (const id of [elsewhere.membershipId, randomUUID(), "1", "%27"])
    for (const path of [`/people/${id}`, `/people/${id}/consent`])
      expect((await page.goto(path))!.status(), path).toBe(404);
  for (const id of [elsewhere.batchId, randomUUID(), "1"])
    expect((await page.goto(`/batches/${id}`))!.status(), id).toBe(404);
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

async function expectRefused(
  contexts: Record<string, BrowserContext>,
  requests: Request[],
) {
  for (const [who, context] of Object.entries(contexts))
    for (const request of requests)
      // Also to a page they may open, because the page's own check must not be the only one.
      for (const url of [undefined, "/sign-in"]) {
        const response = await replay(context, request, url);
        const text = await response.text();
        expect(text, who).not.toMatch(/reset-password#|"created"|"saved"/);
        // Next.js answers 404, a redirect to sign in, or a 200 that carries the 404 for its own code to show.
        const refused =
          response.status() === 404 ||
          response.headers()["x-action-redirect"]?.startsWith("/sign-in") ||
          text.includes("NEXT_HTTP_ERROR_FALLBACK;404");
        expect(refused, `${who} ${url} ${response.status()}`).toBe(true);
      }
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
  await page.getByLabel("Email").fill(newEmail());
  await page.getByLabel("Teacher").check();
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
  await expectRefused(contexts, [resetLink, addition, removal]);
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
test("a teacher's notes and feedback, sent directly by others, change nothing", async ({
  page,
  browser,
}) => {
  const teacher = await addPerson(["teacher"], "Sample Teacher");
  const student = await addPerson(["student"], "Sample Student");
  const batchId = await addBatch("Sample", [teacher.id], [student.id]);
  const activityId = await addActivity(teacher, batchId, "Sample talk");
  const access = accessOf(teacher, "teacher");
  await setActivityStatus(access, activityId, "in_progress");
  await signInAs(page, teacher);
  await page.goto(`/activities/${activityId}/notes`);
  const saving = page.waitForRequest((r) => !!r.headers()["next-action"]);
  await page.getByLabel(/What did you notice/).fill("Private words");
  const typing = await saving;
  await expect(page.getByText(/^Saved\./)).toBeVisible();
  await page.getByRole("button", { name: "Save and write feedback" }).click();
  await page.waitForURL("**/feedback/*");
  await page.getByLabel(/Did well/).fill("Good");
  const draft = await capture(page, "Save as a draft");
  await expect(
    page.getByRole("button", { name: "Reject draft" }),
  ).toBeVisible();
  const share = await capture(page, "Approve and share");
  await expect(page.getByText("Approved by Sample Teacher.")).toBeVisible();
  const id = new URL(page.url()).pathname.split("/").at(-1)!;
  const before = await readEvaluation(access, id);

  // The student the note is about, another teacher, the Director, and nobody.
  const contexts: Record<string, BrowserContext> = {};
  for (const [who, person] of Object.entries({
    student,
    teacher: await addPerson(["teacher"]),
    director: await addPerson(["director"]),
  })) {
    contexts[who] = await browser.newContext();
    await signInAs(await contexts[who].newPage(), person);
  }
  contexts.nobody = await browser.newContext();
  await expectRefused(contexts, [draft, share]);
  for (const [who, context] of Object.entries(contexts)) {
    const text = await (await replay(context, typing)).text();
    expect(text, who).not.toMatch(/"ok":true|"theirs"|Private words/);
  }
  expect(await readEvaluation(access, id)).toEqual(before);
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

test("a Director's requests about consent, batches and imports are refused to others", async ({
  page,
  browser,
}) => {
  const child = await addChild("Sample Child");
  const teacher = await addPerson(["teacher"]);
  const batchId = await addBatch("Sample Batch", [teacher.id], []);
  await signInAs(page, await addPerson(["director"]));

  await page.goto(`/people/${child}/consent`);
  await page.getByLabel("Relationship").selectOption("mother");
  await page.getByLabel("How they agreed").selectOption("in_person");
  const consent = await capture(page, "Record consent");
  await page.waitForURL(`**/people/${child}`);

  await page.goto(`/batches/${batchId}/students/new`);
  await page.getByRole("checkbox", { name: "Sample Child" }).last().check();
  const enrolment = await capture(page, "Add to the batch");
  await page.waitForURL(`**/batches/${batchId}`);

  await page.goto("/people/import");
  await page
    .getByLabel("Or paste the rows here")
    .fill(`Name,Email,Phone\nSample Intruder,${newEmail()},0000000000`);
  await page.getByRole("button", { name: "Check the list" }).click();
  const button = page.getByRole("button", { name: "Add 1 student" });
  await expect(button).toBeVisible();
  const saving = await capture(page, "Add 1 student");
  await expect(page.getByText("1 student added")).toBeVisible();

  const contexts: Record<string, BrowserContext> = {
    nobody: await browser.newContext(),
    // Even the teacher of this very batch.
    teacher: await browser.newContext(),
    student: await browser.newContext(),
  };
  await signInAs(await contexts.teacher!.newPage(), teacher);
  await signInAs(
    await contexts.student!.newPage(),
    await addPerson(["student"]),
  );
  await expectRefused(contexts, [consent, enrolment, saving]);
  for (const context of Object.values(contexts)) await context.close();
});

test("what a teacher's browser receives holds no private details, and no other batch", async ({
  page,
}) => {
  const teacher = await addPerson(["teacher"]);
  const child = await addChild("Sample Child");
  const mine = await addBatch("Sample Mine", [teacher.id], [child]);
  const other = await addBatch("Sample Other", [], [child]);
  const { email, student } = await readPerson(await setupDirector(), child);
  await signInAs(page, teacher);
  for (const path of ["/teacher", `/teacher/batches/${mine}`]) {
    const text = await (await page.goto(path))!.text();
    expect(text).toContain("Sample Mine");
    for (const secret of [
      email!,
      student!.dateOfBirth!,
      student!.guardianName!,
      student!.guardianPhone!,
      student!.phone,
      "under 18",
      "consent",
      "Sample Other",
    ])
      expect(text, `${path} ${secret}`).not.toContain(secret);
  }
  const response = await page.goto(`/teacher/batches/${other}`);
  expect(response!.status()).toBe(404);
  await expect(page.getByText("Sample Child")).toHaveCount(0);
});

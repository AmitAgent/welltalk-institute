import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type TenantScope } from "@/db";
import {
  batches,
  courses,
  memberships,
  membershipRoles,
  SECTION_KINDS,
  type ResourceSection,
} from "@/db/schema";
import { AccessError, requirePermission, type Access } from "@/modules/access";
import { ask, hasBudget, refuse, reserve } from "@/modules/ai/budget";
import {
  MATERIAL_PROMPT,
  materialRequest,
  readMaterialAnswer,
  type SentPage,
} from "@/modules/ai/material";
import { redact } from "@/modules/ai/redact";
import { aiSettings, type AiSettings } from "@/modules/ai/settings";
import { CHANGED_MEANWHILE, MAX_SECTIONS, openDraft, updateVersion } from ".";
import {
  loadSources,
  lockOpenResource,
  recordResource,
  requireOwnResource,
  type Resource,
} from "./records";

const BY_HAND = "Nothing is lost. Write the section by hand, or try again.";
const OVER_BUDGET =
  "This month's AI budget is used up. Write the section by hand.";
/** About five full pages. More costs more and makes worse material. */
const MAX_CHARACTERS = 12_000;

export async function materialAiState(
  access: Access,
  id: string,
  settings = aiSettings(),
): Promise<"off" | "ready" | "over_budget"> {
  requirePermission(access, "resources.manage");
  if (!settings) return "off";
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    await requireOwnResource(scope, access, id);
    return (await hasBudget(scope, settings)) ? "ready" : "over_budget";
  });
}

const askSchema = z.object({
  sourceId: z.uuid(),
  fromPage: z.number().int().min(1),
  toPage: z.number().int().min(1),
});
export type AskInput = z.input<typeof askSchema>;

/** A lesson should not hold anyone's name. If it does, the names of everyone at the institute are taken out. */
async function loadPrivate({ tenantId, tx }: TenantScope, resource: Resource) {
  const people = await tx
    .select({ name: memberships.name, role: membershipRoles.role })
    .from(memberships)
    .innerJoin(
      membershipRoles,
      and(
        eq(membershipRoles.tenantId, memberships.tenantId),
        eq(membershipRoles.membershipId, memberships.id),
      ),
    )
    .where(eq(memberships.tenantId, tenantId));
  const [place] = await tx
    .select({ course: courses.name })
    .from(batches)
    .innerJoin(
      courses,
      and(
        eq(courses.tenantId, batches.tenantId),
        eq(courses.id, batches.courseId),
      ),
    )
    .where(
      and(eq(batches.tenantId, tenantId), eq(batches.id, resource.batchId)),
    );
  const named = (student: boolean) =>
    people
      .filter((person) => (person.role === "student") === student)
      .map((person) => person.name);
  return {
    students: named(true),
    teachers: named(false),
    places: [resource.batchName, place!.course],
  };
}

const PAGE = /^=== Page (\d+) ===$/m;

/** The chosen pages as one text, with private words taken out. */
async function prepare(
  scope: TenantScope,
  resource: Resource,
  { sourceId, fromPage, toPage }: z.output<typeof askSchema>,
) {
  const source = (await loadSources(scope, resource.id)).find(
    (one) => one.id === sourceId,
  );
  if (!source) throw new AccessError("not_found");
  const pages = source.pages
    .map((text, i) => ({ page: i + 1, text }))
    .filter(({ page, text }) => page >= fromPage && page <= toPage && text);
  if (pages.length === 0)
    return refuse("There is no text on these pages. Choose others.");
  if (pages.reduce((sum, page) => sum + page.text.length, 0) > MAX_CHARACTERS)
    return refuse(
      "That is too much text for one section. Choose fewer pages, about five at most.",
    );
  const safe = redact(
    // A line in the file that looks like our own must not move a page.
    pages
      .map(
        ({ page, text }) =>
          `=== Page ${page} ===\n${text.replace(/^===/gm, "= =")}`,
      )
      .join("\n"),
    await loadPrivate(scope, resource),
  );
  const parts = safe.text.split(PAGE).slice(1);
  const sent: SentPage[] = [];
  for (let i = 0; i < parts.length; i += 2)
    sent.push({ page: Number(parts[i]), text: parts[i + 1]!.trim() });
  return { safe, sent, sourceId };
}

/** Only shown to the teacher. Nothing is sent. */
export async function previewMaterialForAi(
  access: Access,
  id: string,
  input: AskInput,
  settings = aiSettings(),
): Promise<{ text: string }> {
  requirePermission(access, "resources.manage");
  const chosen = askSchema.parse(input);
  if (!settings) return refuse("AI is switched off. Write by hand.");
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const resource = await lockOpenResource(scope, access, id);
    return { text: (await prepare(scope, resource, chosen)).safe.text };
  });
}

const sectionSchema = askSchema.extend({
  /** What the teacher saw and agreed to send. */
  text: z.string().max(40_000),
  kind: z.enum(SECTION_KINDS, "Choose one."),
  /** Null for a new section. Otherwise the AI's items in this one are replaced, and the teacher's stay. */
  key: z.uuid().nullable(),
  rev: z.number().int().min(0),
  title: z.string().trim().min(1).max(120),
});
export type AiSectionInput = z.input<typeof sectionSchema>;

/** The open draft and the section to replace, exactly as the teacher saw it. */
async function find(
  scope: TenantScope,
  access: Access,
  id: string,
  { key, rev }: { key: string | null; rev: number },
) {
  const draft = await openDraft(scope, access, id);
  const old = draft.sections.find((section) => section.key === key);
  if (key && old?.rev !== rev) refuse(CHANGED_MEANWHILE);
  if (!key && draft.sections.length >= MAX_SECTIONS)
    refuse(`Use at most ${MAX_SECTIONS} sections.`);
  return { draft, old };
}

/** Writes one section into the draft. No lock is held while waiting, and the other sections are never touched. */
export async function draftSectionWithAi(
  access: Access,
  id: string,
  input: AiSectionInput,
  settings: AiSettings | null = aiSettings(),
): Promise<void> {
  requirePermission(access, "resources.manage");
  const chosen = sectionSchema.parse(input);
  if (!settings) return refuse("AI is switched off. Write by hand.");
  const { usageId, request, safe, sent, kind } = await getDatabase().withTenant(
    access.tenantId,
    async (scope) => {
      const resource = await lockOpenResource(scope, access, id);
      const { old } = await find(scope, access, id, chosen);
      const { safe, sent } = await prepare(scope, resource, chosen);
      if (safe.text !== chosen.text)
        refuse("The lesson or a name has changed. Check the text again.");
      const kind = old?.kind ?? chosen.kind;
      const request = materialRequest(
        kind,
        resource.level &&
          redact(resource.level, await loadPrivate(scope, resource)).text,
        sent,
      );
      const usageId = await reserve(
        scope,
        access,
        settings,
        request,
        { resourceId: id },
        MATERIAL_PROMPT,
        OVER_BUDGET,
      );
      return { usageId, request, safe, sent, kind };
    },
  );

  const { items, removed } = await ask(
    access,
    settings,
    usageId,
    request,
    (answer) => readMaterialAnswer(answer, sent, safe),
    BY_HAND,
  );
  if (items.length === 0 && removed.length === 0)
    return refuse("The AI found nothing to write from these pages.");

  await getDatabase().withTenant(access.tenantId, async (scope) => {
    await lockOpenResource(scope, access, id);
    // Everything again: the teacher may have changed the section while the AI was writing, and their words win.
    const { draft, old } = await find(scope, access, id, chosen);
    const section: ResourceSection = {
      key: old?.key ?? randomUUID(),
      kind,
      title: old?.title ?? chosen.title,
      rev: chosen.rev + 1,
      items: [
        ...(old?.items.filter((item) => item.by === "teacher") ?? []),
        ...items.map(({ text, more, page, quote }) => ({
          id: randomUUID(),
          text,
          more,
          by: "ai" as const,
          place: { sourceId: chosen.sourceId, page, quote },
        })),
      ],
      removed,
      ai: { model: settings.provider.model, promptVersion: MATERIAL_PROMPT },
    };
    await updateVersion(scope, draft.id, {
      sections: old
        ? draft.sections.map((one) => (one.key === old.key ? section : one))
        : [...draft.sections, section],
    });
    await recordResource(scope, access, "ai_drafted", id);
  });
}

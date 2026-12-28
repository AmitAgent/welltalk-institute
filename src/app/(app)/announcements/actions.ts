"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireAccess } from "@/app/access";
import { toErrors, type Errors } from "@/app/form-state";
import {
  correctAnnouncement,
  markAnnouncementOpened,
  previewAnnouncement,
  publishAnnouncement,
  takeDownAnnouncement,
  type AnnouncementWords,
  type NewAnnouncement,
  type Preview,
} from "@/modules/announcements";

export async function previewAction(
  input: NewAnnouncement,
): Promise<{ preview: Preview } | { errors: Errors }> {
  const access = await requireAccess("announcements.write");
  try {
    return { preview: await previewAnnouncement(access, input) };
  } catch (error) {
    return { errors: toErrors(error) };
  }
}

export async function publishAction(
  id: string,
  input: NewAnnouncement,
): Promise<Errors> {
  const access = await requireAccess("announcements.write");
  try {
    await publishAnnouncement(access, String(id), input);
  } catch (error) {
    return toErrors(error);
  }
  redirect(`/announcements/${id}`);
}

export async function correctAction(
  id: string,
  input: AnnouncementWords & { seen: number },
): Promise<Errors> {
  const access = await requireAccess("announcements.write");
  try {
    await correctAnnouncement(access, String(id), input);
  } catch (error) {
    return toErrors(error);
  }
  redirect(`/announcements/${id}`);
}

export async function takeDownAction(id: string): Promise<Errors> {
  const access = await requireAccess("announcements.write");
  try {
    await takeDownAnnouncement(access, String(id));
  } catch (error) {
    return toErrors(error);
  }
  refresh();
  return {};
}

export async function announcementOpenedAction(versionId: string) {
  const access = await requireAccess("announcements.read");
  await markAnnouncementOpened(access, String(versionId));
  // So "New" is gone when they go back.
  refresh();
}

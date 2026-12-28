"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireAccess } from "@/app/access";
import { toErrors, type Errors } from "@/app/form-state";
import type { Access } from "@/modules/access";
import {
  archiveTask,
  assignTask,
  changeTask,
  createTask,
  endAssignment,
  openTask,
  type AssignInput,
  type TaskInput,
} from "@/modules/practice";

async function run(
  work: (access: Access) => Promise<unknown>,
): Promise<Errors> {
  const access = await requireAccess();
  try {
    await work(access);
  } catch (error) {
    return toErrors(error);
  }
  refresh();
  return {};
}

export async function savePracticeAction(
  where: { courseId: string } | { id: string; rev: number },
  input: TaskInput,
): Promise<Errors> {
  const access = await requireAccess();
  let id: string;
  try {
    if ("id" in where) {
      id = String(where.id);
      await changeTask(access, id, input, Number(where.rev));
    } else id = await createTask(access, String(where.courseId), input);
  } catch (error) {
    return toErrors(error);
  }
  redirect(`/practice/${id}`);
}
export async function openPracticeAction(id: string, open: boolean) {
  return run((access) => openTask(access, String(id), open === true));
}
export async function archivePracticeAction(id: string, archived: boolean) {
  return run((access) => archiveTask(access, String(id), archived === true));
}
export async function assignPracticeAction(id: string, input: AssignInput) {
  return run((access) => assignTask(access, String(id), input));
}
export async function endAssignmentAction(id: string, assignmentId: string) {
  return run((access) =>
    endAssignment(access, String(id), String(assignmentId)),
  );
}

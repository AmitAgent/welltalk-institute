import { getDatabase } from "@/db";
import { addDays, dayIn, type Day } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import { requirePermission, type Access } from "@/modules/access";
import {
  loadOwnFeedback,
  type FeedbackForMe,
} from "@/modules/evaluations/student";
import { loadOwnPractice } from "@/modules/practice/student";
import { loadOpenQuizzes } from "@/modules/quizzes/student";
import { loadMaterial, ownBatchIds } from "@/modules/resources/student";
import { inOrder, type Todo } from "./rules";

export type { Todo } from "./rules";

/** Material is something to read, not a task, so it is new for a few days and then only on its own page. */
export const NEW_DAYS = 7;

export type OwnTodo = {
  todos: Todo[];
  newMaterial: { id: string; title: string; by: string; publishedOn: Day }[];
  /** All of it, opened or not. The home page shows it below, so it is read only once. */
  feedback: FeedbackForMe[];
};

/**
 * What waits for the person who asks. Each part comes from the module that owns it and is chosen by their own id.
 * Work of a batch they have left is not in it; feedback from there stays under their feedback.
 */
export async function readTodo(
  access: Access,
  now = new Date(),
): Promise<OwnTodo> {
  for (const permission of [
    "quizzes.take",
    "practice.do",
    "feedback.read_own",
    "resources.read_published",
  ] as const)
    requirePermission(access, permission);
  return getDatabase().withTenant(access.tenantId, async (scope) => {
    const zone = getEnv().TIME_ZONE;
    const dayOf = (at: Date) => dayIn(zone, at);
    const batchIds = await ownBatchIds(scope, access);
    const quizzes = await loadOpenQuizzes(scope, access, now);
    const { assigned } = await loadOwnPractice(scope, access);
    const feedback = await loadOwnFeedback(scope, access);
    const material = await loadMaterial(scope, access);
    return {
      feedback,
      todos: inOrder(
        [
          ...quizzes.map(({ id, title, closesAt, minutes, state }): Todo => ({
            kind: "quiz",
            id,
            title,
            closesAt,
            minutes,
            writing: state === "writing",
          })),
          ...assigned
            .filter((task) => !task.done)
            .map(({ id, title, by, dueOn }): Todo => ({
              kind: "practice",
              id,
              title,
              by,
              dueOn,
            })),
          // One line for an activity: its page shows what was said to them and to their group.
          ...feedback
            .filter((one) => !one.opened && batchIds.includes(one.batchId))
            .sort((a, b) => Number(!!a.group) - Number(!!b.group))
            .filter(
              (one, i, all) =>
                all.findIndex((o) => o.activityId === one.activityId) === i,
            )
            .map(({ id, title, approvedBy, sharedAt }): Todo => ({
              kind: "feedback",
              id,
              title,
              by: approvedBy,
              sharedAt,
            })),
        ],
        dayOf(now),
        dayOf,
      ),
      newMaterial: material
        .map(({ one, resource }) => ({
          id: resource.id,
          title: resource.title,
          by: one.publishedBy,
          publishedOn: dayOf(one.publishedAt),
        }))
        .filter(
          ({ publishedOn }) => publishedOn > addDays(dayOf(now), -NEW_DAYS),
        )
        .sort((a, b) => b.publishedOn.localeCompare(a.publishedOn)),
    };
  });
}

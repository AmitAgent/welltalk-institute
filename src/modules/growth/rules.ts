import type { Day } from "@/lib/dates";
import {
  RIGHT_OF_TEN,
  sameTopic,
  type Outcome,
} from "@/modules/quizzes/results";
import type { PracticeKind } from "@/modules/practice/rules";

/** Pure rules, without the database and without AI, so each suggestion can be explained in one sentence. */

export const MAX_STEPS = 3;
/** Older evidence says little about today. */
export const STEP_DAYS = 60;
/** Fewer marked questions than this say nothing about a topic. */
export const ENOUGH_QUESTIONS = 3;

type Feedback = {
  id: string;
  title: string;
  type: string;
  day: Day;
  at: Date;
  nextStep: string;
  approvedBy: string;
  group: string | null;
  mark: { given: number; outOf: number } | null;
};
type Quiz = {
  quizId: string;
  title: string;
  day: Day;
  at: Date;
  answers: { topic: string; difficulty: string; outcome: Outcome }[];
};
type Task = { id: string; title: string; topic: string };
type Assigned = Task & {
  by: string;
  note: string;
  dueOn: Day | null;
  done: boolean;
};
type Try = {
  id: string;
  taskId: string;
  title: string;
  topic: string;
  kind: PracticeKind;
  day: Day;
  at: Date;
  counts: { right: number; checked: number } | null;
};
export type Evidence = {
  feedback: Feedback[];
  quizzes: Quiz[];
  assigned: Assigned[];
  /** What the student may choose. */
  choose: Task[];
  tries: Try[];
};

export type StepReason =
  | { from: "assigned"; by: string; dueOn: Day | null; note: string }
  | {
      from: "feedback";
      by: string;
      title: string;
      day: Day;
      group: string | null;
    }
  | { from: "quiz"; title: string; day: Day; right: number; asked: number }
  | { from: "practice"; day: Day; right: number; checked: number };
export type Step = {
  /** Says what it rests on. New evidence gives a new key, so what a teacher removed does not hide it. */
  key: string;
  /** The practice to open, when there is one. */
  taskId: string | null;
  /** The teacher's words, or null when the screen says it from the subject. */
  text: string | null;
  /** The topic or the title of a practice. */
  subject: string;
  reason: StepReason;
};

const isWeak = (right: number, asked: number) =>
  asked > 0 && right * 10 < asked * RIGHT_OF_TEN;

/** All suggestions, the most important first: what a teacher gave, what a teacher wrote, then quizzes, then practice. */
export function suggestSteps(evidence: Evidence, from: Day): Step[] {
  const { assigned, choose, tries } = evidence;
  const steps: Step[] = assigned
    .filter((task) => !task.done)
    .map((task) => ({
      key: `assigned:${task.id}`,
      taskId: task.id,
      text: null,
      subject: task.title,
      reason: {
        from: "assigned",
        by: task.by,
        dueOn: task.dueOn,
        note: task.note,
      },
    }));
  const taken = new Set(steps.map((step) => step.taskId));

  const [newest] = evidence.feedback
    .filter((one) => one.nextStep && one.day >= from)
    // A student's own step comes before their group's, when both came from the same day.
    .sort(
      (a, b) =>
        b.day.localeCompare(a.day) || Number(!!a.group) - Number(!!b.group),
    );
  if (newest)
    steps.push({
      key: `feedback:${newest.id}`,
      taskId: null,
      text: newest.nextStep,
      subject: newest.title,
      reason: {
        from: "feedback",
        by: newest.approvedBy,
        title: newest.title,
        day: newest.day,
        group: newest.group,
      },
    });

  // Only the newest quiz that asked about a topic counts for it.
  const seen: string[] = [];
  for (const quiz of [...evidence.quizzes].sort(
    (a, b) => b.at.getTime() - a.at.getTime(),
  ))
    for (const topic of new Set(quiz.answers.map((one) => one.topic))) {
      if (seen.some((one) => sameTopic(one, topic))) continue;
      const marked = quiz.answers.filter(
        (one) => one.topic === topic && one.outcome !== "waiting",
      );
      if (marked.length === 0) continue;
      seen.push(topic);
      const right = marked.filter((one) => one.outcome === "right").length;
      if (quiz.day < from || !isWeak(right, marked.length)) continue;
      // Practised since: then the next quiz has to show it.
      if (tries.some((one) => sameTopic(one.topic, topic) && one.at > quiz.at))
        continue;
      const task = [...assigned, ...choose].find(
        (one) => sameTopic(one.topic, topic) && !taken.has(one.id),
      );
      if (task) taken.add(task.id);
      steps.push({
        key: `quiz:${quiz.quizId}:${topic}`,
        taskId: task?.id ?? null,
        text: null,
        subject: topic,
        reason: {
          from: "quiz",
          title: quiz.title,
          day: quiz.day,
          right,
          asked: marked.length,
        },
      });
    }

  const open = new Set([...assigned, ...choose].map((task) => task.id));
  const last = new Map<string, Try>();
  for (const one of [...tries].sort((a, b) => b.at.getTime() - a.at.getTime()))
    if (!last.has(one.taskId)) last.set(one.taskId, one);
  for (const one of last.values())
    if (
      one.counts &&
      one.day >= from &&
      open.has(one.taskId) &&
      !taken.has(one.taskId) &&
      isWeak(one.counts.right, one.counts.checked)
    )
      steps.push({
        key: `practice:${one.id}`,
        taskId: one.taskId,
        text: null,
        subject: one.title,
        reason: { from: "practice", day: one.day, ...one.counts },
      });
  return steps;
}

export type StepChange = {
  key: string;
  change: "changed" | "removed" | "restored";
  text: string | null;
  by: string;
};
export type ShownStep = Step & { changedBy: string | null };

/** `changes` has the newest first. What a teacher removed leaves room for the next one. */
export function applyChanges(steps: Step[], changes: StepChange[]) {
  const shown: ShownStep[] = [];
  const removed: ShownStep[] = [];
  for (const step of steps) {
    const change = changes.find((one) => one.key === step.key);
    if (change?.change === "removed")
      removed.push({ ...step, changedBy: change.by });
    else if (change?.change === "changed")
      shown.push({ ...step, text: change.text, changedBy: change.by });
    else shown.push({ ...step, changedBy: null });
  }
  return { shown: shown.slice(0, MAX_STEPS), removed };
}

export type Point = { day: Day; right: number; of: number };
export type Comparison = {
  source: "mark" | "quiz" | "practice";
  name: string;
  first: Point;
  last: Point;
  /** Only with the same number of questions. Otherwise the two facts stand alone. */
  change: "more" | "same" | "fewer" | null;
};

const between = (first: Point, last: Point): Comparison["change"] =>
  first.of !== last.of
    ? null
    : last.right > first.right
      ? "more"
      : last.right < first.right
        ? "fewer"
        : "same";

/**
 * The first and the newest of the same kind of task. Marks: the same type of activity out of the same highest mark, for
 * the student alone. Quizzes: the same topic and difficulty with enough questions. Practice: the same practice on
 * another day. Different sources are never put together, and an empty list means there is not enough evidence yet.
 */
export function compareSimilar({
  feedback,
  quizzes,
  tries,
}: Pick<Evidence, "feedback" | "quizzes" | "tries">): Comparison[] {
  const lines = new Map<
    string,
    { source: Comparison["source"]; name: string; points: Point[] }
  >();
  const add = (
    source: Comparison["source"],
    key: string,
    name: string,
    point: Point,
  ) => {
    const id = `${source}:${key.toLowerCase()}`;
    const line = lines.get(id) ?? { source, name, points: [] };
    line.points.push(point);
    lines.set(id, line);
  };
  for (const { type, day, mark, group } of feedback)
    if (mark && !group)
      add("mark", `${type}:${mark.outOf}`, type, {
        day,
        right: mark.given,
        of: mark.outOf,
      });
  for (const quiz of quizzes) {
    const marked = quiz.answers.filter((one) => one.outcome !== "waiting");
    const kinds = new Set(
      marked.map((one) => `${one.topic}\n${one.difficulty}`),
    );
    for (const kind of kinds) {
      const [topic, difficulty] = kind.split("\n") as [string, string];
      const asked = marked.filter(
        (one) => one.topic === topic && one.difficulty === difficulty,
      );
      if (asked.length < ENOUGH_QUESTIONS) continue;
      add("quiz", kind, `${topic} (${difficulty})`, {
        day: quiz.day,
        right: asked.filter((one) => one.outcome === "right").length,
        of: asked.length,
      });
    }
  }
  for (const { taskId, title, day, counts } of tries)
    if (counts)
      add("practice", taskId, title, {
        day,
        right: counts.right,
        of: counts.checked,
      });
  return [...lines.values()].flatMap(({ source, name, points }) => {
    // The lists have the newest first; of one day the newest counts, but the very first try stays the first.
    const sorted = points
      .toReversed()
      .sort((a, b) => a.day.localeCompare(b.day));
    const [first, last] = [sorted[0]!, sorted.at(-1)!];
    if (first.day === last.day) return [];
    return [{ source, name, first, last, change: between(first, last) }];
  });
}

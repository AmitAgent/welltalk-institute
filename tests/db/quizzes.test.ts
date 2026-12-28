import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { getDatabase } from "@/db";
import type { Access } from "@/modules/access";
import { endPlace, listPlacesNow } from "@/modules/batches";
import {
  allowAttempt,
  archiveQuiz,
  changeTimes,
  closeNow,
  createQuiz,
  listQuizzes,
  markAnswer,
  pickAgain,
  publishQuiz,
  readQuiz,
} from "@/modules/quizzes";
import { addOral, listOral, withdrawOral } from "@/modules/quizzes/oral";
import {
  addQuestion,
  archiveQuestion,
  changeQuestion,
  readBank,
  readQuestion,
} from "@/modules/quizzes/questions";
import {
  listOwnQuizzes,
  readOwnQuiz,
  saveAnswer,
  startQuiz,
  submitQuiz,
} from "@/modules/quizzes/student";
import { createClass, type Class } from "./class";
import {
  clock,
  fillBank,
  later,
  mcq,
  open,
  publishedQuiz,
  quizInput,
  SECRET,
} from "./quiz-class";
import { auditedActions, createInstitute } from "./world";

const tenantId = process.env.INSTITUTE_ID!;
let group: Class;
let other: Class;
let courseId: string;
let asha: Access;
let bala: Access;
beforeAll(async () => {
  await createInstitute(undefined, tenantId);
  group = await createClass(tenantId);
  other = await createClass(tenantId);
  courseId = await fillBank(group);
  [asha, bala] = group.students as [Access, Access];
});

const DENIED = /not_found|forbidden/;
const writing = async (who: Access, id: string, now?: Date) =>
  (await readOwnQuiz(who, id, now)).writing!;
/** Answers every question: the choice given, and words for open ones. */
async function answerAll(who: Access, id: string, choice: number) {
  await startQuiz(who, id);
  const { attemptId, questions } = await writing(who, id);
  for (const question of questions)
    await saveAnswer(who, attemptId, {
      questionId: question.id,
      answer: question.choices ? choice : "Could I have a pen?",
    });
  return { attemptId, questions };
}

describe("the right answers stay on the server until the quiz closes", () => {
  /** Nothing a student gets may hold a word, a name of a field or a number of the key. */
  const expectNoKey = (value: unknown) =>
    expect(JSON.stringify(value)).not.toMatch(
      new RegExp(
        `${SECRET.explanation}|${SECRET.example}|correct|explanation|example|"key":\\{|"right":"|topic|difficulty`,
      ),
    );

  it("in no answer to the student, in any state", async () => {
    const { id } = await publishedQuiz(group);
    const before = later(-10);
    expectNoKey(await readOwnQuiz(asha, id, before));
    expectNoKey(await listOwnQuizzes(asha));
    expectNoKey(await readOwnQuiz(asha, id));
    const { attemptId, questions } = await answerAll(asha, id, 1);
    expectNoKey(await readOwnQuiz(asha, id));
    // Saving says "saved" for a right answer and for a wrong one.
    for (const answer of [0, 1, 2])
      expect(
        await saveAnswer(asha, attemptId, {
          questionId: questions.find((q) => q.choices)!.id,
          answer,
        }),
      ).toBe("saved");
    await submitQuiz(asha, attemptId);
    const done = await readOwnQuiz(asha, id);
    expect(done.state).toBe("done");
    expect(done.results).toBeNull();
    expectNoKey(done);
    // The last moment before it closes, and the first one after.
    const { closesAt } = done;
    expectNoKey(await readOwnQuiz(asha, id, new Date(+closesAt - 1)));
    const after = await readOwnQuiz(asha, id, closesAt);
    expect(after.state).toBe("results");
    expect(JSON.stringify(after)).toContain(SECRET.explanation);
    expect(JSON.stringify(after)).toContain(SECRET.example);
  });

  it("in no refusal, whatever is sent", async () => {
    const { id } = await publishedQuiz(group);
    await startQuiz(asha, id);
    const { attemptId, questions } = await writing(asha, id);
    const choice = questions.find((q) => q.choices)!.id;
    const words = questions.find((q) => !q.choices)!.id;
    for (const [questionId, answer] of [
      [choice, 99],
      [choice, "Could you"],
      [words, 1],
      [randomUUID(), 1],
      [choice, -1],
      ["x", 1],
      [choice, null],
      [choice, { correct: 1 }],
    ]) {
      const error = await saveAnswer(asha, attemptId, {
        questionId,
        answer,
      } as never).catch((e: Error) => e);
      expect(error).toBeInstanceOf(Error);
      expectNoKey([(error as Error).message, error]);
    }
  });

  it("through no service of the teacher that a student could call directly", async () => {
    const quiz = await publishedQuiz(group);
    const { id } = quiz;
    const question = quiz.sets[0]!.questions[0]!;
    await startQuiz(asha, id);
    const { attemptId } = await writing(asha, id);
    for (const attempt of [
      () => readQuiz(asha, id),
      () => listQuizzes(asha),
      () => readBank(asha),
      () => readBank(asha, courseId),
      () => readQuestion(asha, question.id),
      () => closeNow(asha, id),
      () =>
        changeTimes(asha, id, {
          opensAt: clock(later(-5)),
          closesAt: clock(later(1)),
        }),
      () => pickAgain(asha, id),
      () => publishQuiz(asha, id),
      () => archiveQuiz(asha, id),
      () => allowAttempt(asha, id, asha.membershipId, "x"),
      () => createQuiz(asha, group.batchId, quizInput()),
      () => addQuestion(asha, courseId, mcq()),
      () => changeQuestion(asha, question.id, mcq()),
      () => archiveQuestion(asha, question.id, true),
      () =>
        markAnswer(asha, id, {
          attemptId,
          questionId: question.id,
          result: "right",
          comment: "",
          reason: "",
          seen: 0,
        }),
      () => listOral(asha, group.batchId),
    ])
      await expect(attempt(), String(attempt)).rejects.toThrow(DENIED);
  });

  it("nor while another class still answers the same question", async () => {
    // Its own course, where both quizzes must take the same questions.
    const own = await createClass(tenantId);
    await fillBank(own);
    const student = own.students[0]!;
    const first = await publishedQuiz(own);
    const second = await publishedQuiz(own, { closesAt: clock(later(120)) });
    const { attemptId, questions } = await answerAll(student, first.id, 0);
    await closeNow(own.teacher, first.id);
    // What a teacher says about an open answer can give it away as well.
    await markAnswer(own.teacher, first.id, {
      attemptId,
      questionId: questions.find((q) => !q.choices)!.id,
      result: "right",
      comment: "MARKED-COMMENT",
      reason: "",
      seen: 0,
    });
    const now = later(1);
    const hidden = await readOwnQuiz(student, first.id, now);
    expect(hidden.state).toBe("results");
    expect(JSON.stringify(hidden)).not.toMatch(
      /SECRET|MARKED-COMMENT|"right":"|"outcome":"(right|wrong|partly)"/,
    );
    expect(hidden.results!.counts).toMatchObject({ right: 0, wrong: 0 });
    await closeNow(own.teacher, second.id);
    const shown = await readOwnQuiz(student, first.id, now);
    expect(shown.results!.counts.wrong).toBe(2);
    expect(JSON.stringify(shown)).toContain(SECRET.explanation);
    expect(JSON.stringify(shown)).toContain("MARKED-COMMENT");
  });
});

describe("time and tries", () => {
  it("nothing is accepted after the minutes, and what was saved counts", async () => {
    const { id } = await publishedQuiz(group);
    const start = new Date();
    await startQuiz(asha, id, start);
    const { attemptId, questions, leftMs } = await writing(asha, id, start);
    expect(leftMs).toBe(5 * 60_000);
    const one = questions.find((q) => q.choices)!;
    const save = (answer: number, now: Date) =>
      saveAnswer(asha, attemptId, { questionId: one.id, answer }, now);
    expect(await save(1, new Date(+later(5, start) - 1))).toBe("saved");
    expect(await save(0, later(5, start))).toBe("late");
    const page = await readOwnQuiz(asha, id, later(5, start));
    expect(page.state).toBe("done");
    const quiz = await readQuiz(group.teacher, id, later(5, start));
    const [attempt] = quiz.students.find(
      (s) => s.id === asha.membershipId,
    )!.attempts;
    expect(attempt).toMatchObject({ finished: true, submittedAt: null });
    expect(attempt!.counts).toMatchObject({ right: 1, none: 2 });
  });

  it("the closing time wins over the minutes", async () => {
    const { id, closesAt } = await publishedQuiz(group);
    const start = new Date(+closesAt - 90_000);
    await startQuiz(asha, id, start);
    expect((await writing(asha, id, start)).leftMs).toBe(90_000);
  });

  it("after a lost connection the saved answers and the same clock are there", async () => {
    const { id } = await publishedQuiz(group);
    const { attemptId, questions } = await answerAll(asha, id, 2);
    const again = await writing(asha, id, later(2));
    expect(again.attemptId).toBe(attemptId);
    expect(again.leftMs).toBeLessThan(3 * 60_000 + 1000);
    expect(again.answers).toEqual(
      Object.fromEntries(
        questions.map((q) => [q.id, q.choices ? 2 : "Could I have a pen?"]),
      ),
    );
    // Pressed again, also twice at once: still the same try.
    await Promise.all([startQuiz(asha, id), startQuiz(asha, id)]);
    expect((await writing(asha, id)).attemptId).toBe(attemptId);
  });

  it("one try only, and nothing changes after handing in", async () => {
    const { id } = await publishedQuiz(group);
    const { attemptId, questions } = await answerAll(asha, id, 1);
    await submitQuiz(asha, attemptId);
    await expect(startQuiz(asha, id)).rejects.toThrow(/already done/);
    expect(
      await saveAnswer(asha, attemptId, {
        questionId: questions[0]!.id,
        answer: questions[0]!.choices ? 0 : "x",
      }),
    ).toBe("late");
  });

  it("a teacher can allow another try, with a reason and another set, until it closes", async () => {
    const { id, sets } = await publishedQuiz(group);
    const allow = (reason: string, now?: Date) =>
      allowAttempt(group.teacher, id, asha.membershipId, reason, now);
    await expect(allow("Power cut")).rejects.toThrow(DENIED);
    const first = await answerAll(asha, id, 1);
    await expect(allow("Power cut")).rejects.toThrow(/can still write/);
    await submitQuiz(asha, first.attemptId);
    await expect(allow(" ")).rejects.toThrow(/Write why/);
    await allow("Power cut");
    await startQuiz(asha, id);
    const second = await writing(asha, id);
    expect(second.answers).toEqual({});
    const ids = (questions: { id: string }[]) =>
      questions.map((q) => q.id).sort();
    expect(ids(second.questions)).not.toEqual(ids(first.questions));
    await submitQuiz(asha, second.attemptId);
    const { students } = await readQuiz(group.teacher, id);
    const { attempts } = students.find((s) => s.id === asha.membershipId)!;
    expect(attempts.map((a) => [a.number, a.reason])).toEqual([
      [1, null],
      [2, "Power cut"],
    ]);
    expect(new Set(attempts.map((a) => a.set)).size).toBe(2);
    expect(sets).toHaveLength(2);
    // Then the answers are visible, so there is no fair try any more.
    await expect(allow("Late", later(61))).rejects.toThrow(/has closed/);
  });

  it("another try is not offered to someone who has left the batch meanwhile", async () => {
    const own = await createClass(tenantId);
    await fillBank(own);
    const student = own.students[0]!;
    const { id } = await publishedQuiz(own);
    const { attemptId } = await answerAll(student, id, 1);
    await submitQuiz(student, attemptId);
    await allowAttempt(own.teacher, id, student.membershipId, "Power cut");
    expect((await readOwnQuiz(student, id)).state).toBe("can_start");
    const place = (await listPlacesNow(own.director, "student")).find(
      (one) => one.personId === student.membershipId,
    )!;
    await endPlace(own.director, "student", place.id);
    expect((await readOwnQuiz(student, id)).state).toBe("done");
    await expect(startQuiz(student, id)).rejects.toThrow(DENIED);
  });

  it("opens and closes on time, and a closed quiz never opens again", async () => {
    const { id } = await publishedQuiz(group, {
      opensAt: clock(later(10)),
      closesAt: clock(later(20)),
    });
    await expect(startQuiz(asha, id)).rejects.toThrow(/not open yet/);
    expect((await readOwnQuiz(asha, id)).state).toBe("upcoming");
    await expect(startQuiz(asha, id, later(21))).rejects.toThrow(/has closed/);
    expect((await readOwnQuiz(asha, id, later(21))).state).toBe("missed");
    const times = { opensAt: clock(later(10)), closesAt: clock(later(40)) };
    await expect(
      changeTimes(group.teacher, id, times, later(21)),
    ).rejects.toThrow(/has closed/);
    // More time while it is open also reaches the student who is writing.
    const now = new Date();
    const at = (minutes: number) => later(minutes, now);
    await startQuiz(asha, id, at(17));
    await changeTimes(group.teacher, id, times, at(18));
    expect((await writing(asha, id, at(18))).leftMs).toBe(4 * 60_000);
    await closeNow(group.teacher, id, at(19));
    expect((await readOwnQuiz(asha, id, at(19))).state).toBe("results");
  });

  it("students get different sets of the same shape", async () => {
    const { id } = await publishedQuiz(group);
    await startQuiz(asha, id);
    await startQuiz(bala, id);
    const [one, two] = [await writing(asha, id), await writing(bala, id)];
    expect(one.questions).toHaveLength(two.questions.length);
    const shared = one.questions.filter((q) =>
      two.questions.some((other) => other.id === q.id),
    );
    expect(shared).toEqual([]);
  });
});

describe("marking and results", () => {
  it("choices are marked by the server, open answers by the teacher, and a changed mark keeps the first", async () => {
    const { id } = await publishedQuiz(group);
    const { attemptId, questions } = await answerAll(asha, id, 1);
    const words = questions.find((q) => !q.choices)!.id;
    const choice = questions.find((q) => q.choices)!.id;
    const mark = (over: object = {}) =>
      markAnswer(group.teacher, id, {
        attemptId,
        questionId: words,
        result: "partly",
        comment: "Add please.",
        reason: "",
        seen: 0,
        ...over,
      });
    await expect(mark()).rejects.toThrow(/still writing/);
    await submitQuiz(asha, attemptId);
    await expect(mark({ questionId: choice })).rejects.toThrow(/by itself/);
    expect((await readQuiz(group.teacher, id)).waiting).toBe(1);
    await mark();
    await expect(mark()).rejects.toThrow(/meanwhile/);
    await expect(mark({ seen: 1, result: "right" })).rejects.toThrow(
      /Write why/,
    );
    await mark({ seen: 1, result: "right", reason: "I misread it" });
    const quiz = await readQuiz(group.teacher, id);
    expect(quiz.waiting).toBe(0);
    expect(quiz.topics).toMatchObject([
      { topic: "Polite requests", right: 3, asked: 3, explainAgain: false },
    ]);
    const { rows } = await getDatabase().withTenant(tenantId, ({ tx }) =>
      tx.execute(
        sql`select version, result from quiz_marks where attempt_id = ${attemptId} order by version`,
      ),
    );
    expect(rows).toEqual([
      { version: 1, result: "partly" },
      { version: 2, result: "right" },
    ]);
    const own = await readOwnQuiz(asha, id, later(61));
    expect(own.results!.counts).toMatchObject({ right: 3, waiting: 0 });
    // The reason is for teachers.
    expect(JSON.stringify(own)).not.toContain("misread");
    expect(await auditedActions(tenantId, id)).toEqual([
      "quiz.created",
      "quiz.published",
      "quiz.marked",
      "quiz.marked",
    ]);
  });

  it("shows which topics to explain again, from the last try of each student", async () => {
    const { id } = await publishedQuiz(group);
    for (const [who, choice] of [
      [asha, 0],
      [bala, 1],
    ] as const)
      await submitQuiz(who, (await answerAll(who, id, choice)).attemptId);
    const quiz = await readQuiz(group.teacher, id);
    expect(quiz.topics).toMatchObject([
      { right: 2, wrong: 2, waiting: 2, asked: 4, explainAgain: true },
    ]);
    expect(quiz.students).toHaveLength(3);
  });
});

describe("the quiz and its questions", () => {
  it("a published quiz keeps its words when the bank changes", async () => {
    const quiz = await publishedQuiz(group);
    const question = quiz.sets[0]!.questions.find((q) => q.choices)!;
    await changeQuestion(
      group.teacher,
      question.id,
      mcq({ prompt: "Changed later", correct: 0 }),
    );
    const after = await readQuiz(group.teacher, quiz.id);
    expect(after.sets).toEqual(quiz.sets);
    await expect(pickAgain(group.teacher, quiz.id)).rejects.toThrow(
      /published/,
    );
    await changeQuestion(
      group.teacher,
      question.id,
      mcq({ prompt: question.prompt }),
    );
  });

  it("says plainly when the bank is too small, and makes nothing", async () => {
    const before = (await listQuizzes(group.teacher)).length;
    await expect(
      createQuiz(
        group.teacher,
        group.batchId,
        quizInput({
          sets: 3,
        }),
      ),
    ).rejects.toThrow(/needs? 6 easy choice questions.*the bank has 4/);
    expect(await listQuizzes(group.teacher)).toHaveLength(before);
  });

  it("refuses times and questions that make no sense", async () => {
    const make = (over: object) =>
      createQuiz(group.teacher, group.batchId, quizInput(over));
    await expect(make({ closesAt: clock(later(-5)) })).rejects.toThrow();
    await expect(make({ opensAt: "tomorrow" })).rejects.toThrow(/date/);
    await expect(make({ minutes: 0 })).rejects.toThrow(/1 minute/);
    await expect(make({ parts: [] })).rejects.toThrow(/one question/);
    const add = (over: object) =>
      addQuestion(group.teacher, courseId, mcq(over));
    await expect(add({ correct: null })).rejects.toThrow(/right answer/);
    await expect(add({ choices: ["a", "", ""] })).rejects.toThrow(/2 choices/);
    await expect(add({ choices: ["a", "A"] })).rejects.toThrow(/the same/);
  });

  it("a gap between choices does not move the right one, and a topic keeps one spelling", async () => {
    const id = await addQuestion(
      group.teacher,
      courseId,
      mcq({
        topic: "polite REQUESTS",
        difficulty: "hard",
        choices: ["", "no", "", "yes"],
        correct: 3,
      }),
    );
    expect(await readQuestion(group.teacher, id)).toMatchObject({
      topic: "Polite requests",
      choices: ["no", "yes"],
      key: { correct: 1 },
    });
    await archiveQuestion(group.teacher, id, true);
    await expect(
      createQuiz(
        group.teacher,
        group.batchId,
        quizInput({
          sets: 1,
          parts: [
            {
              topic: "Polite requests",
              difficulty: "hard",
              open: false,
              count: 1,
            },
          ],
        }),
      ),
    ).rejects.toThrow(/the bank has 0/);
  });
});

describe("other people", () => {
  it("another batch's teacher and students, and the Director, get nothing", async () => {
    const { id } = await publishedQuiz(group);
    for (const who of [other.teacher, group.director])
      await expect(readQuiz(who, id)).rejects.toThrow(DENIED);
    expect(await listQuizzes(other.teacher)).toEqual([]);
    await expect(readBank(other.teacher, courseId)).rejects.toThrow(DENIED);
    const stranger = other.students[0]!;
    await expect(readOwnQuiz(stranger, id)).rejects.toThrow(DENIED);
    await expect(startQuiz(stranger, id)).rejects.toThrow(DENIED);
    const { attemptId, questions } = await answerAll(asha, id, 1);
    // Not even another student of the same batch.
    await expect(
      saveAnswer(bala, attemptId, { questionId: questions[0]!.id, answer: 0 }),
    ).rejects.toThrow(DENIED);
    await expect(submitQuiz(bala, attemptId)).rejects.toThrow(DENIED);
  });

  it("a draft is invisible to students", async () => {
    const id = await createQuiz(group.teacher, group.batchId, quizInput());
    await expect(readOwnQuiz(asha, id)).rejects.toThrow(DENIED);
    await expect(startQuiz(asha, id)).rejects.toThrow(DENIED);
    expect((await listOwnQuizzes(asha)).map((q) => q.id)).not.toContain(id);
  });
});

it("the database itself keeps a published quiz, handed-in answers and marks as they are", async () => {
  const quiz = await publishedQuiz(group);
  const { attemptId } = await answerAll(asha, quiz.id, 1);
  await submitQuiz(asha, attemptId);
  const run = (statement: ReturnType<typeof sql>) =>
    getDatabase()
      .withTenant(tenantId, ({ tx }) => tx.execute(statement))
      .then(
        () => "allowed",
        ({ cause }: { cause: { code: string } }) => cause.code,
      );
  expect(
    await run(sql`delete from quiz_variants where quiz_id = ${quiz.id}`),
  ).toBe("P0001");
  expect(await run(sql`update quiz_keys set keys = '{}'`)).toBe("42501");
  expect(
    await run(sql`update quizzes set minutes = 90 where id = ${quiz.id}`),
  ).toBe("P0001");
  expect(
    await run(
      sql`update quiz_answers set choice = 1, text = null where attempt_id = ${attemptId}`,
    ),
  ).toBe("P0001");
  expect(await run(sql`update quiz_marks set result = 'right'`)).toBe("42501");
  expect(await run(sql`delete from quiz_answers`)).toBe("42501");
});

it("questions asked in class have their own record, for teachers of the batch only", async () => {
  const input = {
    studentId: asha.membershipId,
    topic: "Greetings",
    question: "How do you greet a guest?",
    result: "partly" as const,
  };
  await addOral(group.teacher, group.batchId, input);
  await expect(
    addOral(group.teacher, group.batchId, {
      ...input,
      studentId: other.students[0]!.membershipId,
    }),
  ).rejects.toThrow(/Choose a student/);
  await expect(addOral(other.teacher, group.batchId, input)).rejects.toThrow(
    DENIED,
  );
  const [record] = await listOral(group.teacher, group.batchId);
  expect(record).toMatchObject({
    studentName: "Asha Sample",
    topic: "Greetings",
    result: "partly",
    askedBy: "Teacher One",
  });
  await withdrawOral(group.teacher, group.batchId, record!.id, "Wrong person");
  expect(await listOral(group.teacher, group.batchId)).toMatchObject([
    { withdrawnReason: "Wrong person" },
  ]);
});

it("an open question from the bank can be used by itself", async () => {
  const id = await addQuestion(
    group.teacher,
    courseId,
    open({ kind: "correction", topic: "Verbs", prompt: "She go home." }),
  );
  const quiz = await publishedQuiz(group, {
    sets: 1,
    parts: [{ topic: "Verbs", difficulty: "easy", open: true, count: 1 }],
  });
  expect(quiz.sets[0]!.questions.map((q) => q.id)).toEqual([id]);
});

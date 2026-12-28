import type { OwnQuiz } from "@/modules/quizzes/student";

export const whenText = (quiz: OwnQuiz, moment: (at: Date) => string) =>
  ({
    upcoming: `Opens ${moment(quiz.opensAt)}.`,
    can_start: `Open until ${moment(quiz.closesAt)}.`,
    writing: "The clock is running.",
    done: `Handed in. Answers are shown after ${moment(quiz.closesAt)}.`,
    missed: "Closed. You did not do it.",
    results: "See your answers.",
  })[quiz.state];

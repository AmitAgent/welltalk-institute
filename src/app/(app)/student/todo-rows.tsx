import { PersonRow, RowList } from "@/components/ui/person-row";
import { dayText } from "@/lib/dates";
import { momentText, today } from "@/lib/today";
import type { Todo } from "@/modules/todo";
import { count } from "../batches/text";

const row = (todo: Todo) => {
  switch (todo.kind) {
    case "quiz":
      return {
        href: `/my-quizzes/${todo.id}` as const,
        name: `${todo.writing ? "Go on with the quiz" : "Take the quiz"}: ${todo.title}`,
        detail: todo.writing
          ? "Your time is running."
          : `${count(todo.minutes, "minute")}. Open until ${momentText(todo.closesAt)}.`,
      };
    case "practice":
      return {
        href: `/my-practice/${todo.id}` as const,
        name: `Practise: ${todo.title}`,
        detail: `From ${todo.by}. ${
          !todo.dueOn
            ? "Any day."
            : todo.dueOn < today()
              ? `It was for ${dayText(todo.dueOn)}. You can still do it.`
              : `Until ${dayText(todo.dueOn)}.`
        }`,
      };
    case "feedback":
      return {
        href: `/student/feedback/${todo.id}` as const,
        name: `Read your feedback: ${todo.title}`,
        detail: `From ${todo.by}.`,
      };
  }
};

export const TodoRows = ({ todos }: { todos: Todo[] }) =>
  todos.length === 0 ? (
    <p>Nothing waits for you now. New work from your teacher appears here.</p>
  ) : (
    <RowList>
      {todos.map((todo) => (
        <PersonRow key={`${todo.kind}:${todo.id}`} {...row(todo)} />
      ))}
    </RowList>
  );

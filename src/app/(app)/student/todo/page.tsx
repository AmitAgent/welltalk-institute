import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { readTodo } from "@/modules/todo";
import { TodoRows } from "../todo-rows";

export const metadata: Metadata = { title: "To do" };

export default async function TodoPage() {
  const access = await requireAccess("home.student");
  const { todos } = await readTodo(access);
  return (
    <>
      <PageHeader title="To do" after="What closes first is at the top." />
      <PageBody>
        <TodoRows todos={todos} />
        <div>
          <ButtonLink wide variant="secondary" href="/student">
            Back to home
          </ButtonLink>
        </div>
      </PageBody>
    </>
  );
}

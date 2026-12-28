import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { PersonRow, RowList } from "@/components/ui/person-row";
import { EmptyState } from "@/components/ui/states";
import { localTime } from "@/lib/dates";
import { getEnv } from "@/lib/env";
import { listTaughtBatches } from "@/modules/batches";
import { readBankOfBatch } from "@/modules/quizzes/questions";
import { isChoice } from "@/modules/quizzes/results";
import { NewQuizForm, type Supply } from "../forms";

export const metadata: Metadata = { title: "New quiz" };

export default async function NewQuizPage({
  searchParams,
}: PageProps<"/quizzes/new">) {
  const access = await requireAccess("quizzes.manage");
  const batches = await listTaughtBatches(access);
  const { batch: asked } = await searchParams;
  const batch =
    batches.length === 1 ? batches[0] : batches.find((one) => one.id === asked);
  if (!batch)
    return (
      <>
        <PageHeader title="For which batch?" before="New quiz" />
        <PageBody>
          <RowList>
            {batches.map((one) => (
              <PersonRow
                key={one.id}
                name={one.name}
                href={`/quizzes/new?batch=${one.id}`}
                detail={one.courseName}
              />
            ))}
          </RowList>
        </PageBody>
      </>
    );
  const { courseId, questions } = await readBankOfBatch(access, batch.id);
  const supply = new Map<string, Supply>();
  for (const { topic, difficulty, kind, archived } of questions) {
    if (archived) continue;
    const open = !isChoice(kind);
    const key = `${topic}\n${difficulty}\n${open}`;
    const have = (supply.get(key)?.have ?? 0) + 1;
    supply.set(key, { topic, difficulty, open, have });
  }
  const now = new Date();
  const zone = getEnv().TIME_ZONE;
  return (
    <>
      <PageHeader title="New quiz" before={batch.name} />
      <PageBody>
        {supply.size === 0 ? (
          <EmptyState title="The question bank is empty">
            <p>Write a few questions first. A quiz is picked from them.</p>
            <ButtonLink wide href={`/quizzes/questions/new?course=${courseId}`}>
              Write a question
            </ButtonLink>
          </EmptyState>
        ) : (
          <NewQuizForm
            batchId={batch.id}
            opensAt={localTime(now, zone)}
            closesAt={localTime(new Date(+now + 30 * 60_000), zone)}
            supply={[...supply.values()]}
          />
        )}
      </PageBody>
    </>
  );
}

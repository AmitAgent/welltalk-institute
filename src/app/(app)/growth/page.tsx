import type { Metadata } from "next";
import { requireAccess } from "@/app/access";
import { PageBody, PageHeader } from "@/components/shell/app-shell";
import { ButtonLink } from "@/components/ui/button";
import { readOwnGrowth } from "@/modules/growth";
import { Comparisons, Steps, Timeline } from "./profile";

export const metadata: Metadata = { title: "My growth" };

export default async function GrowthPage({
  searchParams,
}: PageProps<"/growth">) {
  const access = await requireAccess("growth.read_own");
  const { steps, comparisons, timeline } = await readOwnGrowth(access);
  return (
    <>
      <PageHeader
        title="My growth"
        before={access.name}
        after="Only you and the teachers of your batches can see this page."
      />
      <PageBody>
        <Steps
          steps={steps}
          controls={(step) =>
            step.taskId && (
              <div>
                <ButtonLink
                  wide
                  variant="secondary"
                  href={`/my-practice/${step.taskId}`}
                >
                  Practise
                </ButtonLink>
              </div>
            )
          }
        />
        <Comparisons comparisons={comparisons} />
        <Timeline
          timeline={timeline}
          all={(await searchParams).all === "1"}
          allHref="?all=1"
        />
      </PageBody>
    </>
  );
}

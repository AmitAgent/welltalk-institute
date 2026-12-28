import { notFound, redirect } from "next/navigation";
import { nextPage } from "@/lib/next-page";
import { getAccess } from "@/modules/access/current";

/**
 * The address a teacher copies for WhatsApp. It says nothing about whether the feedback exists. It is outside the
 * signed-in pages, whose own check would forget where the student wanted to go.
 */
export default async function FeedbackLinkPage({
  params,
}: PageProps<"/feedback/[evaluation]">) {
  const { evaluation } = await params;
  const here = nextPage(`/feedback/${evaluation}`);
  if (!here) notFound();
  if (!(await getAccess())) redirect(`/sign-in?next=${here}`);
  redirect(`/student/feedback/${evaluation}`);
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PlainPage } from "@/components/shell/plain-page";
import { getAccess } from "@/modules/access/current";
import { CodeForm } from "./form";

export const metadata: Metadata = { title: "Enter your code" };

export default async function CodePage() {
  if (await getAccess()) redirect("/");
  return (
    <PlainPage title="Enter your code">
      <CodeForm />
    </PlainPage>
  );
}

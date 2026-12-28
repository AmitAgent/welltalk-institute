import { notFound } from "next/navigation";
import { localOnly } from "@/app/dev/local-only";
import { AppShell, PageBody, PageHeader } from "@/components/shell/app-shell";
import { currentItem } from "@/components/shell/menu";
import { EmptyState } from "@/components/ui/states";
import { SAMPLE_HOMES, SAMPLE_MENUS } from "./sample";

export default async function ShellPreview({
  params,
}: PageProps<"/dev/shells/[role]/[[...page]]">) {
  localOnly();
  const { role, page } = await params;
  if (role !== "director" && role !== "teacher" && role !== "student")
    notFound();

  const menu = SAMPLE_MENUS[role];
  const path = ["/dev/shells", role, ...(page ?? [])].join("/");
  const item = currentItem(menu, path);
  if (item?.href !== path) notFound();
  const Home = SAMPLE_HOMES[role];

  return (
    <AppShell menu={menu} menuNote="Sample data for design review">
      {page ? (
        <>
          <PageHeader title={item.label} before="Sample page" />
          <PageBody>
            <EmptyState title="Only a sample">
              This page shows how the menu marks where you are. The real page
              comes in a later part.
            </EmptyState>
          </PageBody>
        </>
      ) : (
        <Home />
      )}
    </AppShell>
  );
}

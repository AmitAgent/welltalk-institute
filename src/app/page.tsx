import { redirect } from "next/navigation";
import { homeOf } from "@/app/menu";
import { requireAccess } from "@/app/access";

export default async function StartPage() {
  redirect(homeOf(await requireAccess()));
}

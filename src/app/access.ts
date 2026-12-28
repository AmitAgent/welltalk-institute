import { notFound, redirect } from "next/navigation";
import {
  AccessError,
  can,
  type Access,
  type Permission,
} from "@/modules/access";
import { getAccess } from "@/modules/access/current";

/** For pages and actions behind sign-in. The services check permissions again; this only decides where to send people. */
export async function requireAccess(permission?: Permission): Promise<Access> {
  const access = await getAccess();
  if (!access) redirect("/sign-in");
  if (access.needsTwoFactor) redirect("/two-factor");
  if (permission && !can(access, permission)) notFound();
  return access;
}

/** Not allowed and not there look the same from outside. */
export function hideRefusal(error: unknown): never {
  if (error instanceof AccessError) notFound();
  throw error;
}

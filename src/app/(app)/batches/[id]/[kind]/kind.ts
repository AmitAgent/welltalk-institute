import { notFound } from "next/navigation";
import type { PlaceKind } from "@/modules/batches";

/** The word in the address, such as "teachers". */
export function kindFrom(word: string): PlaceKind {
  if (word === "teachers") return "teacher";
  if (word === "students") return "student";
  notFound();
}

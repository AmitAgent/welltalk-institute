import { notFound } from "next/navigation";

/**
 * Every page under /dev calls this first. True only under `next dev`; a build answers 404.
 * These pages export no metadata, because Next.js sends a page's title even with a 404.
 */
export function localOnly() {
  if (process.env.NODE_ENV !== "development") notFound();
}

import type { Route } from "next";
import { expect, it } from "vitest";
import { currentItem, splitForBar } from "@/components/shell/menu";

const menu = ["/teacher", "/teacher/batches", "/teacher/students"].map(
  (path) => ({ href: path as Route, label: path }),
);

it.each([
  ["/teacher", "/teacher"],
  ["/teacher/batches", "/teacher/batches"],
  ["/teacher/batches/5", "/teacher/batches"],
  ["/teacher/batches-old", "/teacher"],
  ["/teachers", undefined],
])("on %s the current item is %s", (path, expected) => {
  expect(currentItem(menu, path)?.href).toBe(expected);
});

it("the bottom bar never holds more than four places and loses nothing", () => {
  const items = (n: number) =>
    Array.from({ length: n }, (_, i) => ({
      href: `/${i}` as Route,
      label: `${i}`,
    }));
  expect(splitForBar(items(4))).toEqual({ bar: items(4), more: [] });
  const { bar, more } = splitForBar(items(6));
  expect(bar).toHaveLength(3);
  expect([...bar, ...more]).toEqual(items(6));
});

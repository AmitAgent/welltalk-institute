import { describe, expect, it } from "vitest";
import { assertDisposable } from "../../scripts/lib/guard";

const url = (rest: string) => `postgresql://owner:hunter2@${rest}`;

describe("reset guard", () => {
  it.each(["welltalk_dev", "welltalk_test", "welltalk_e2e"])(
    "allows local %s",
    (name) => {
      expect(() =>
        assertDisposable(url(`127.0.0.1:5434/${name}`), "test"),
      ).not.toThrow();
    },
  );

  it.each([
    ["another project's port", url("127.0.0.1:5432/welltalk_dev")],
    ["no port", url("127.0.0.1/welltalk_dev")],
    ["another database name", url("127.0.0.1:5434/other_project")],
    ["a longer name", url("127.0.0.1:5434/welltalk_dev_live")],
    ["another host", url("db.example.com:5434/welltalk_dev")],
    ["a lookalike host", url("localhost.example.com:5434/welltalk_dev")],
    ["a host override", url("127.0.0.1:5434/welltalk_dev?host=db.example.com")],
    ["no address", ""],
  ])("refuses %s without printing the password", (_, address) => {
    expect(() => assertDisposable(address, "test")).toThrow(/^Refused/);
    expect(() => assertDisposable(address, "test")).not.toThrow(/hunter2/);
  });

  it("refuses in production even for a local address", () => {
    expect(() =>
      assertDisposable(url("127.0.0.1:5434/welltalk_dev"), "production"),
    ).toThrow(/production/);
  });
});

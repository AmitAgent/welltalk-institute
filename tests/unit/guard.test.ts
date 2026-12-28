import { describe, expect, it, vi } from "vitest";
import { demoUrls } from "../../scripts/lib/demo";
import { assertDemo, assertDisposable } from "../../scripts/lib/guard";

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

describe("demo guard", () => {
  const demo = url("127.0.0.1:5434/welltalk_demo");

  it("the demo commands accept the demo database and no other", () => {
    expect(() => assertDemo(demo, "test")).not.toThrow();
    for (const address of [
      url("127.0.0.1:5434/welltalk_dev"),
      url("127.0.0.1:5434/welltalk_test"),
      url("127.0.0.1:5434/welltalk_e2e"),
      url("127.0.0.1:5434/welltalk_demo_live"),
      url("127.0.0.1:5434/welltalk_demo?dbname=welltalk_dev"),
      url("127.0.0.1:5432/welltalk_demo"),
      url("db.example.com:5434/welltalk_demo"),
      "",
    ]) {
      expect(() => assertDemo(address, "test"), address).toThrow(/^Refused/);
      expect(() => assertDemo(address, "test")).not.toThrow(/hunter2/);
    }
    expect(() => assertDemo(demo, "production")).toThrow(/production/);
  });

  it("the other commands refuse the demo database", () => {
    expect(() => assertDisposable(demo, "test")).toThrow(/^Refused/);
  });

  it("never reads the address of the development database", () => {
    vi.stubEnv("DATABASE_URL", url("127.0.0.1:5434/welltalk_dev"));
    vi.stubEnv("DATABASE_OWNER_URL", url("db.example.com:5434/live"));
    for (const address of Object.values(demoUrls("one", "two")))
      expect(new URL(address)).toMatchObject({
        host: "127.0.0.1:5434",
        pathname: "/welltalk_demo",
      });
    // A password cannot smuggle in another address either.
    const odd = "x@db.example.com:1/live?host=db.example.com#";
    expect(new URL(demoUrls(odd, odd).owner).host).toBe("127.0.0.1:5434");
    vi.unstubAllEnvs();
  });
});

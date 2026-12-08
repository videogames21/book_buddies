import { describe, expect, it } from "vitest";
import { sideOf } from "./side";

describe("sideOf (§8.2.12)", () => {
  it("opens on Grown-up sign-in", () => {
    expect(sideOf({})).toBe("sign-in");
    expect(sideOf({ as: "parent" })).toBe("sign-in");
  });

  it("shows Create account with mode=sign-up, with as=parent or no as", () => {
    expect(sideOf({ mode: "sign-up" })).toBe("sign-up");
    expect(sideOf({ as: "parent", mode: "sign-up" })).toBe("sign-up");
  });

  it("lets as=child override mode, so the Kid side never shows Create account", () => {
    expect(sideOf({ as: "child" })).toBe("child");
    expect(sideOf({ as: "child", mode: "sign-up" })).toBe("child");
  });

  it("treats any other as or mode as Grown-up sign-in", () => {
    expect(sideOf({ as: "admin", mode: "sign-up" })).toBe("sign-in");
    expect(sideOf({ mode: "other" })).toBe("sign-in");
    expect(sideOf({ as: ["child", "parent"] })).toBe("child");
  });
});

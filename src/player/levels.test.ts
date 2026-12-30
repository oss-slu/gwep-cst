import { describe, expect, it } from "vitest";
import { shownLevel } from "./levels.ts";

describe("shownLevel (#131)", () => {
  const shared = {};

  it("is a level slide's own level, whatever the address says", () => {
    expect(shownLevel([1, 2, 3], { level: 3 }, "level=1")).toBe(3);
  });

  it("is the level the address names on a shared slide", () => {
    expect(shownLevel([1, 2, 3], shared, "level=2")).toBe(2);
    expect(shownLevel([1, 2, 3], shared, "?level=3")).toBe(3);
  });

  it.each(["", "level=", "level=4", "level=2.0", "level=two", "other=2"])(
    "falls back to the first level for %j",
    (search) => {
      expect(shownLevel([1, 2, 3], shared, search)).toBe(1);
    },
  );

  it("falls back to the session's first level if it lacks the named one", () => {
    expect(shownLevel([2, 3], shared, "level=1")).toBe(2);
  });

  it("is undefined in a session without levels", () => {
    expect(shownLevel([], shared, "level=2")).toBeUndefined();
  });
});

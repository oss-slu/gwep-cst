import { describe, expect, it } from "vitest";
import {
  LEVEL_MESSAGES,
  levelPath,
  misplacedLevelSlides,
  sessionLevels,
} from "./levels.ts";
import type { Level } from "./schema.ts";
import { sessionSchema } from "./session-schema.ts";

/** Slides with these levels, in order; undefined is a slide for every level. */
const slides = (...levels: (Level | undefined)[]) =>
  levels.map((level) => (level === undefined ? {} : { level }));

describe("misplacedLevelSlides", () => {
  it.each([
    ["no level slides", slides(undefined, undefined)],
    ["no slides at all", slides()],
    ["one level only", slides(2, 2)],
    [
      "opening, Levels 1 to 3, closing",
      slides(undefined, undefined, 1, 1, 2, 3, 3, undefined),
    ],
    ["a level left out", slides(undefined, 1, 3, undefined)],
    ["level slides with no shared slides", slides(1, 2, 3)],
  ])("accepts %s", (_name, session) => {
    expect(misplacedLevelSlides(session)).toEqual([]);
  });

  it("finds a level slide after a higher level", () => {
    expect(misplacedLevelSlides(slides(undefined, 2, 1, 3))).toEqual([
      { index: 2, problem: "out-of-order" },
    ]);
  });

  it("finds a level that comes back after a higher one", () => {
    expect(misplacedLevelSlides(slides(1, 2, 1, 2))).toEqual([
      { index: 2, problem: "out-of-order" },
    ]);
  });

  it("finds every slide for every level between level slides, in slide order", () => {
    expect(
      misplacedLevelSlides(slides(1, undefined, undefined, 1, 2, undefined)),
    ).toEqual([
      { index: 1, problem: "between-levels" },
      { index: 2, problem: "between-levels" },
    ]);
  });

  it("reports both problems in slide order", () => {
    expect(misplacedLevelSlides(slides(3, undefined, 1))).toEqual([
      { index: 1, problem: "between-levels" },
      { index: 2, problem: "out-of-order" },
    ]);
  });
});

describe("sessionLevels", () => {
  it("lists the levels a session has, in order, once each", () => {
    expect(sessionLevels(slides(undefined, 2, 2, 3, undefined))).toEqual([
      2, 3,
    ]);
    expect(sessionLevels(slides(undefined, 1, 2, 3))).toEqual([1, 2, 3]);
  });

  it("finds none in a session without levels", () => {
    expect(sessionLevels(slides(undefined, undefined))).toEqual([]);
  });
});

describe("levelPath", () => {
  const session: { id: string; level?: Level }[] = [
    { id: "welcome" },
    { id: "a1", level: 1 },
    { id: "b1", level: 1 },
    { id: "a2", level: 2 },
    { id: "a3", level: 3 },
    { id: "closing" },
  ];
  const ids = (level: Level) =>
    levelPath(session, level).map((slide) => slide.id);

  it("keeps the shared slides and the level's own, in session order", () => {
    expect(ids(1)).toEqual(["welcome", "a1", "b1", "closing"]);
    expect(ids(2)).toEqual(["welcome", "a2", "closing"]);
    expect(ids(3)).toEqual(["welcome", "a3", "closing"]);
  });
});

describe("the session level rule", () => {
  const title = (id: string, level?: Level) => ({
    type: "title",
    id,
    heading: `Fixture ${id}`,
    ...(level === undefined ? {} : { level }),
  });
  const parse = (...slideList: object[]) =>
    sessionSchema.safeParse({
      slug: "levels",
      number: 1,
      title: "Levels",
      slides: slideList,
    });
  const issues = (result: ReturnType<typeof parse>) =>
    result.error?.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`,
    );

  it("accepts levels in order between the shared opening and closing", () => {
    const result = parse(
      title("welcome"),
      title("basic", 1),
      title("intermediate", 2),
      title("advanced", 3),
      title("closing"),
    );
    expect(result.success).toBe(true);
  });

  it("points at the level of each misplaced slide, with a plain message", () => {
    const result = parse(
      title("welcome"),
      title("intermediate", 2),
      title("basic", 1),
      title("calendar"),
      title("advanced", 3),
    );
    expect(issues(result)).toEqual([
      `slides.2.level: ${LEVEL_MESSAGES["out-of-order"]}`,
      `slides.3.level: ${LEVEL_MESSAGES["between-levels"]}`,
    ]);
  });

  it("rejects a level that is not 1, 2 or 3", () => {
    const result = parse(title("welcome"), { ...title("hard"), level: 4 });
    expect(issues(result)).toEqual(["slides.1.level: Level must be 1, 2 or 3"]);
  });
});

import { LEVELS, type Level } from "./schema.ts";

interface LevelledSlide {
  readonly level?: Level;
}

/** Why a slide is in the wrong place for its level. */
export type LevelProblem = "out-of-order" | "between-levels";

export interface MisplacedSlide {
  /** Position in the session's slides, counted from 0. */
  readonly index: number;
  readonly problem: LevelProblem;
}

export const LEVEL_MESSAGES: Readonly<Record<LevelProblem, string>> = {
  "out-of-order":
    "This slide's level comes after a higher level. Put all Level 1 slides first, then Level 2, then Level 3",
  "between-levels":
    "This slide is for every level but sits between level slides. Move it before or after them, or choose its level",
};

/**
 * The slides out of place for their level. A session runs: slides for every
 * level, then Level 1, then Level 2, then Level 3, then slides for every
 * level again. A session with no level slides is always in order.
 */
export function misplacedLevelSlides(
  slides: readonly LevelledSlide[],
): MisplacedSlide[] {
  const misplaced: MisplacedSlide[] = [];
  let highest = 0;
  // Slides for every level since the last level slide: in the closing part
  // unless another level slide follows them.
  let shared: number[] = [];
  slides.forEach(({ level }, index) => {
    if (level === undefined) {
      if (highest > 0) shared.push(index);
      return;
    }
    for (const between of shared)
      misplaced.push({ index: between, problem: "between-levels" });
    shared = [];
    if (level < highest) misplaced.push({ index, problem: "out-of-order" });
    highest = Math.max(highest, level);
  });
  // Already in slide order: shared slides are reported before the level
  // slide that follows them.
  return misplaced;
}

/** The levels a session has, in order; none for a session without levels. */
export function sessionLevels(slides: readonly LevelledSlide[]): Level[] {
  return LEVELS.filter((level) =>
    slides.some((slide) => slide.level === level),
  );
}

/**
 * The slides a group sees at a level: every slide for every level, and that
 * level's own slides, in session order.
 */
export function levelPath<S extends LevelledSlide>(
  slides: readonly S[],
  level: Level,
): S[] {
  return slides.filter(
    (slide) => slide.level === undefined || slide.level === level,
  );
}

import type { Level } from "./schema.ts";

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
  slides: readonly { readonly level?: Level }[],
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

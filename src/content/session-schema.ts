import { z } from "zod/mini";
import {
  NO_BUILDER_MESSAGE,
  summariesWithoutBuilders,
} from "../slides/meal-summary/schema.ts";
import { slideRegistry } from "../slides/registry.ts";
import {
  LEVEL_MESSAGES,
  levelPath,
  misplacedLevelSlides,
  sessionLevels,
} from "./levels.ts";
import { createSessionSchema, type Level } from "./schema.ts";

/**
 * The meal summaries with no meal builder before them on the slides a group
 * sees: the whole session, or in a session with levels, any level's path
 * (#131). Indices are positions in the whole session.
 */
function lonelySummaries(
  slides: readonly { readonly type: string; readonly level?: Level }[],
): number[] {
  const levels = sessionLevels(slides);
  if (levels.length === 0) return summariesWithoutBuilders(slides);
  const numbered = slides.map((slide, index) => ({ ...slide, index }));
  const lonely = new Set<number>();
  for (const level of levels) {
    const path = levelPath(numbered, level);
    for (const step of summariesWithoutBuilders(path)) {
      const summary = path[step];
      if (summary !== undefined) lonely.add(summary.index);
    }
  }
  return [...lonely].sort((a, b) => a - b);
}

/**
 * The schema every production session must pass, both at build time
 * (validate-content) and when the app loads a session. Slides are checked
 * against the registered slide types only, a meal summary must have a
 * meal builder slide before it at every level it is shown, and level slides
 * run in order (#132).
 */
export const sessionSchema = createSessionSchema(
  slideRegistry.slideSchema,
).check(
  z.superRefine((session, ctx) => {
    for (const index of lonelySummaries(session.slides)) {
      ctx.addIssue({
        code: "custom",
        input: session,
        path: ["slides", index, "type"],
        message: NO_BUILDER_MESSAGE,
      });
    }
    for (const { index, problem } of misplacedLevelSlides(session.slides)) {
      ctx.addIssue({
        code: "custom",
        input: session,
        path: ["slides", index, "level"],
        message: LEVEL_MESSAGES[problem],
      });
    }
  }),
);

export type Session = z.output<typeof sessionSchema>;

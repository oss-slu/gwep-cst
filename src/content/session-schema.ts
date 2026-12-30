import { z } from "zod/mini";
import {
  NO_BUILDER_MESSAGE,
  summariesWithoutBuilders,
} from "../slides/meal-summary/schema.ts";
import { slideRegistry } from "../slides/registry.ts";
import { LEVEL_MESSAGES, misplacedLevelSlides } from "./levels.ts";
import { createSessionSchema } from "./schema.ts";

/**
 * The schema every production session must pass, both at build time
 * (validate-content) and when the app loads a session. Slides are checked
 * against the registered slide types only, a meal summary must have a
 * meal builder slide before it, and level slides run in order (#132).
 */
export const sessionSchema = createSessionSchema(
  slideRegistry.slideSchema,
).check(
  z.superRefine((session, ctx) => {
    for (const index of summariesWithoutBuilders(session.slides)) {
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

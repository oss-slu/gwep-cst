import { z } from "zod/mini";
import type { SlideData } from "../types.ts";

export const mealSummaryFields = {
  heading: z
    .string()
    .check(z.trim(), z.minLength(1, "Heading must not be empty")),
};

export type MealSummarySlideData = SlideData<
  "meal-summary",
  typeof mealSummaryFields
>;

export const NO_BUILDER_MESSAGE =
  "A meal summary needs at least one meal builder slide before it, at its own level or for every level";

/**
 * The meal summaries in a session with no meal builder slide before them:
 * they would have nothing to show.
 */
export function summariesWithoutBuilders(
  slides: readonly { readonly type: string }[],
): number[] {
  const lonely: number[] = [];
  let builders = 0;
  slides.forEach((slide, index) => {
    if (slide.type === "meal-builder") builders += 1;
    if (slide.type === "meal-summary" && builders === 0) lonely.push(index);
  });
  return lonely;
}

import { z } from "zod/mini";
import { imageSchema } from "../../content/schema.ts";
import { repeatedNames } from "../text.ts";
import type { SlideData } from "../types.ts";

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;

/**
 * One food or drink to choose. The name is always shown, so the picture may
 * be marked decorative.
 */
const optionSchema = z.strictObject({
  text: z
    .string()
    .check(z.trim(), z.minLength(1, "Option name must not be empty")),
  image: imageSchema,
});

export const mealBuilderFields = {
  /** The course this slide chooses, shown on the meal summary. */
  course: z
    .string()
    .check(z.trim(), z.minLength(1, "Course name must not be empty")),
  prompt: z
    .string()
    .check(z.trim(), z.minLength(1, "Question must not be empty")),
  options: z.array(optionSchema).check(
    z.minLength(
      MIN_OPTIONS,
      `A meal builder slide needs at least ${String(MIN_OPTIONS)} options`,
    ),
    z.maxLength(
      MAX_OPTIONS,
      `A meal builder slide can have at most ${String(MAX_OPTIONS)} options`,
    ),
    z.superRefine((options, ctx) => {
      for (const name of repeatedNames(options.map((option) => option.text))) {
        ctx.addIssue({
          code: "custom",
          input: options,
          message: `Two options are both called "${name}"; give each option its own name`,
        });
      }
    }),
  ),
};

export type MealBuilderSlideData = SlideData<
  "meal-builder",
  typeof mealBuilderFields
>;

export type MealOption = MealBuilderSlideData["options"][number];

/** True for a meal builder slide; slides are validated before they are shown. */
export function isMealBuilder(slide: {
  readonly type: string;
}): slide is MealBuilderSlideData {
  return slide.type === "meal-builder";
}

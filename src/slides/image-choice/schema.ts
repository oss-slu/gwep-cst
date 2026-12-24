import { z } from "zod/mini";
import { imageSchema } from "../../content/schema.ts";
import type { SlideData } from "../types.ts";

export const MIN_CHOICES = 2;
export const MAX_CHOICES = 6;

/**
 * One picture to choose. The picture is the button, so its description is
 * the button's name: it may not be marked decorative.
 */
const choiceSchema = z
  .strictObject({
    image: imageSchema,
    /** Shown under the picture when it is not empty. */
    caption: z.optional(z.string().check(z.trim())),
  })
  .check(
    z.superRefine((choice, ctx) => {
      if (choice.image.decorative === true) {
        ctx.addIssue({
          code: "custom",
          path: ["image", "decorative"],
          message:
            "A picture to choose needs a description, so it cannot be decorative",
        });
      }
    }),
  );

export const imageChoiceFields = {
  prompt: z
    .string()
    .check(z.trim(), z.minLength(1, "Question must not be empty")),
  choices: z
    .array(choiceSchema)
    .check(
      z.minLength(
        MIN_CHOICES,
        `A picture choice slide needs at least ${String(MIN_CHOICES)} pictures`,
      ),
      z.maxLength(
        MAX_CHOICES,
        `A picture choice slide can have at most ${String(MAX_CHOICES)} pictures`,
      ),
    ),
};

export type ImageChoiceSlideData = SlideData<
  "image-choice",
  typeof imageChoiceFields
>;

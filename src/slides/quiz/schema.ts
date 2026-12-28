import { z } from "zod/mini";
import { imageSchema } from "../../content/schema.ts";
import type { SlideData } from "../types.ts";

export const MIN_OPTIONS = 2;
export const MAX_OPTIONS = 6;

const optionSchema = z.strictObject({
  /** Always shown, so every option button has a name. */
  text: z
    .string()
    .check(z.trim(), z.minLength(1, "Option text must not be empty")),
  image: z.optional(imageSchema),
  /** Exactly one option per slide is the right answer. */
  correct: z.optional(z.boolean()),
});

export const quizFields = {
  prompt: z
    .string()
    .check(z.trim(), z.minLength(1, "Question must not be empty")),
  options: z.array(optionSchema).check(
    z.minLength(
      MIN_OPTIONS,
      `A quiz slide needs at least ${String(MIN_OPTIONS)} options`,
    ),
    z.maxLength(
      MAX_OPTIONS,
      `A quiz slide can have at most ${String(MAX_OPTIONS)} options`,
    ),
    z.superRefine((options, ctx) => {
      const marked = options.filter((option) => option.correct === true);
      if (marked.length !== 1) {
        ctx.addIssue({
          code: "custom",
          input: options,
          message:
            marked.length === 0
              ? "Tick This is the right answer on one option"
              : "Tick This is the right answer on only one option",
        });
      }
    }),
  ),
  /** Shown with the answer. */
  explanation: z.optional(z.string().check(z.trim())),
};

export type QuizSlideData = SlideData<"quiz", typeof quizFields>;

import { z } from "zod/mini";
import { imageSchema } from "../../content/schema.ts";
import type { SlideData } from "../types.ts";

/** Kept small so the question, a picture and every follow-up fit a phone. */
export const MAX_FOLLOW_UPS = 3;

export const discussionFields = {
  prompt: z
    .string()
    .check(z.trim(), z.minLength(1, "Question must not be empty")),
  image: z.optional(imageSchema),
  /** Hidden until the facilitator shows them, all together. */
  followUps: z.optional(
    z
      .array(
        z.strictObject({
          text: z
            .string()
            .check(
              z.trim(),
              z.minLength(1, "Follow-up question must not be empty"),
            ),
        }),
      )
      .check(
        z.maxLength(
          MAX_FOLLOW_UPS,
          `A discussion slide can have at most ${String(MAX_FOLLOW_UPS)} follow-up questions`,
        ),
      ),
  ),
};

export type DiscussionSlideData = SlideData<
  "discussion",
  typeof discussionFields
>;

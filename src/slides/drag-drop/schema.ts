import { z } from "zod/mini";
import { imageSchema } from "../../content/schema.ts";
import type { SlideData } from "../types.ts";

export const MIN_GROUPS = 2;
export const MAX_GROUPS = 4;
export const MIN_ITEMS_PER_GROUP = 1;
export const MAX_ITEMS_PER_GROUP = 6;
export const MAX_ITEMS = 12;

const itemSchema = z.strictObject({
  /** Always shown, so every item button has a name. */
  text: z
    .string()
    .check(z.trim(), z.minLength(1, "Item text must not be empty")),
  image: z.optional(imageSchema),
});

/** A group and the items that belong in it: its items are the answer. */
const groupSchema = z.strictObject({
  name: z
    .string()
    .check(z.trim(), z.minLength(1, "Group name must not be empty")),
  items: z
    .array(itemSchema)
    .check(
      z.minLength(
        MIN_ITEMS_PER_GROUP,
        `A group needs at least ${String(MIN_ITEMS_PER_GROUP)} item`,
      ),
      z.maxLength(
        MAX_ITEMS_PER_GROUP,
        `A group can have at most ${String(MAX_ITEMS_PER_GROUP)} items`,
      ),
    ),
});

type Group = z.output<typeof groupSchema>;

/** Names used more than once, ignoring case: each must be told apart when announced. */
function repeated(names: readonly string[]): string[] {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const name of names) {
    const key = name.toLocaleLowerCase();
    if (seen.has(key)) twice.add(name);
    seen.add(key);
  }
  return [...twice];
}

export const dragDropFields = {
  prompt: z
    .string()
    .check(z.trim(), z.minLength(1, "Question must not be empty")),
  groups: z.array(groupSchema).check(
    z.minLength(
      MIN_GROUPS,
      `A sorting slide needs at least ${String(MIN_GROUPS)} groups`,
    ),
    z.maxLength(
      MAX_GROUPS,
      `A sorting slide can have at most ${String(MAX_GROUPS)} groups`,
    ),
    z.superRefine((groups: Group[], ctx) => {
      const items = groups.flatMap((group) => group.items);
      if (items.length > MAX_ITEMS) {
        ctx.addIssue({
          code: "custom",
          input: groups,
          message: `A sorting slide can have at most ${String(MAX_ITEMS)} items in all`,
        });
      }
      for (const name of repeated(groups.map((group) => group.name))) {
        ctx.addIssue({
          code: "custom",
          input: groups,
          message: `Two groups are both called "${name}"; give each group its own name`,
        });
      }
      for (const text of repeated(items.map((item) => item.text))) {
        ctx.addIssue({
          code: "custom",
          input: groups,
          message: `Two items are both called "${text}"; give each item its own words`,
        });
      }
    }),
  ),
};

export type DragDropSlideData = SlideData<"drag-drop", typeof dragDropFields>;

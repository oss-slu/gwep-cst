import type { DragDropSlideData } from "./schema.ts";

export type Item = DragDropSlideData["groups"][number]["items"][number] & {
  /** The index of the group the item belongs in. */
  readonly group: number;
};

/**
 * The items in the order they start in: one from each group in turn, so
 * neighbours rarely share a group. Always the same order, never shuffled.
 */
export function startingOrder(groups: DragDropSlideData["groups"]): Item[] {
  const longest = Math.max(...groups.map((group) => group.items.length));
  const items: Item[] = [];
  for (let round = 0; round < longest; round += 1) {
    groups.forEach((group, index) => {
      const item = group.items[round];
      if (item !== undefined) items.push({ ...item, group: index });
    });
  }
  return items;
}

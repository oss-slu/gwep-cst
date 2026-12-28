import { imageFields, type CmsField } from "../cms-field.ts";
import {
  MAX_GROUPS,
  MAX_ITEMS,
  MAX_ITEMS_PER_GROUP,
  MIN_GROUPS,
  MIN_ITEMS_PER_GROUP,
} from "./schema.ts";

export const dragDropCmsFields: readonly CmsField[] = [
  {
    name: "prompt",
    label: "Question",
    widget: "string",
    hint: "Shown above the groups, for example: Which animals live on a farm, and which live in the wild?",
  },
  {
    name: "groups",
    label: "Groups",
    widget: "list",
    hint: `Between ${String(MIN_GROUPS)} and ${String(MAX_GROUPS)} groups, with no more than ${String(MAX_ITEMS)} items in all. Put each item in the group where it belongs: the slide mixes them up for the group to sort. Nothing is saved.`,
    min: MIN_GROUPS,
    max: MAX_GROUPS,
    fields: [
      {
        name: "name",
        label: "Group name",
        widget: "string",
        hint: "A few words, for example: Farm animals.",
      },
      {
        name: "items",
        label: "Items that belong in this group",
        widget: "list",
        hint: `Between ${String(MIN_ITEMS_PER_GROUP)} and ${String(MAX_ITEMS_PER_GROUP)} items. Each item needs its own words.`,
        min: MIN_ITEMS_PER_GROUP,
        max: MAX_ITEMS_PER_GROUP,
        fields: [
          {
            name: "text",
            label: "Item",
            widget: "string",
            hint: "The words on the item, for example: Cow.",
          },
          {
            ...imageFields(
              "image",
              "Picture",
              "Optional. Tick Add Picture to show a picture on this item.",
            ),
            required: false,
          },
        ],
      },
    ],
  },
];

import { imageFields, type CmsField } from "../cms-field.ts";
import { MAX_CHOICES, MIN_CHOICES } from "./schema.ts";

export const imageChoiceCmsFields: readonly CmsField[] = [
  {
    name: "prompt",
    label: "Question",
    widget: "string",
    hint: "Shown above the pictures, for example: Which of these would you like to visit?",
  },
  {
    name: "choices",
    label: "Pictures to choose from",
    widget: "list",
    hint: `Between ${String(MIN_CHOICES)} and ${String(MAX_CHOICES)} pictures. The group picks one; nothing is saved.`,
    min: MIN_CHOICES,
    max: MAX_CHOICES,
    fields: [
      imageFields(
        "image",
        "Picture",
        "The picture is what the group presses, so it always needs a description.",
        { decorative: false },
      ),
      {
        name: "caption",
        label: "Words under the picture",
        widget: "string",
        required: false,
        hint: "Optional, a few words, for example: The seaside.",
      },
    ],
  },
];

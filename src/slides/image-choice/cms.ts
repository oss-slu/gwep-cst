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
    fields: [
      imageFields(
        "image",
        "Picture",
        "Every picture here needs a description, so do not tick Decorative picture.",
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

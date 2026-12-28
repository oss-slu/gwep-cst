import { imageFields, type CmsField } from "../cms-field.ts";
import { MAX_OPTIONS, MIN_OPTIONS } from "./schema.ts";

export const mealBuilderCmsFields: readonly CmsField[] = [
  {
    name: "course",
    label: "Course",
    widget: "string",
    hint: "A short name, shown on the meal summary, for example: Main course.",
  },
  {
    name: "prompt",
    label: "Question",
    widget: "string",
    hint: "Shown above the choices, for example: Which main course would you like?",
  },
  {
    name: "options",
    label: "Choices",
    widget: "list",
    hint: `Between ${String(MIN_OPTIONS)} and ${String(MAX_OPTIONS)} choices, each with a picture. The group picks one; it shows on the meal summary and is forgotten when the session closes.`,
    min: MIN_OPTIONS,
    max: MAX_OPTIONS,
    fields: [
      {
        name: "text",
        label: "Name",
        widget: "string",
        hint: "Shown under the picture, for example: Roast chicken.",
      },
      imageFields(
        "image",
        "Picture",
        "The name says what it is, so the picture may be marked decorative.",
      ),
    ],
  },
];

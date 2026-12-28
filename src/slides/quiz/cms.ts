import { imageFields, type CmsField } from "../cms-field.ts";
import { MAX_OPTIONS, MIN_OPTIONS } from "./schema.ts";

export const quizCmsFields: readonly CmsField[] = [
  {
    name: "prompt",
    label: "Question",
    widget: "string",
    hint: "The question for the group, for example: How many minutes are in an hour?",
  },
  {
    name: "options",
    label: "Answer options",
    widget: "list",
    hint: `Between ${String(MIN_OPTIONS)} and ${String(MAX_OPTIONS)} options. Tick This is the right answer on exactly one.`,
    min: MIN_OPTIONS,
    max: MAX_OPTIONS,
    fields: [
      {
        name: "text",
        label: "Option",
        widget: "string",
        hint: "The words on the option, for example: 60.",
      },
      {
        ...imageFields(
          "image",
          "Picture",
          "Optional. Tick Add Picture to show a picture on this option.",
        ),
        required: false,
      },
      {
        name: "correct",
        label: "This is the right answer",
        widget: "boolean",
        required: false,
        hint: "Shown only when the facilitator presses Reveal answer.",
      },
    ],
  },
  {
    name: "explanation",
    label: "Explanation",
    widget: "text",
    required: false,
    hint: "Optional. Shown with the answer, for example: There are 60 minutes in an hour.",
  },
];

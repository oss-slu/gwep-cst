import { imageFields, type CmsField } from "../cms-field.ts";
import { MAX_FOLLOW_UPS } from "./schema.ts";

export const discussionCmsFields: readonly CmsField[] = [
  {
    name: "prompt",
    label: "Question",
    widget: "string",
    hint: "The question for the group to talk about, for example: How did you get to school?",
  },
  {
    ...imageFields(
      "image",
      "Picture",
      "Optional. Tick Add Picture to show a picture under the question.",
    ),
    required: false,
  },
  {
    name: "followUps",
    label: "Follow-up questions",
    widget: "list",
    required: false,
    hint: `Optional, up to ${String(MAX_FOLLOW_UPS)}. Hidden until the facilitator presses Show more questions.`,
    fields: [
      {
        name: "text",
        label: "Follow-up question",
        widget: "string",
      },
    ],
  },
];

import type { CmsField } from "../cms-field.ts";

export const mealSummaryCmsFields: readonly CmsField[] = [
  {
    name: "heading",
    label: "Heading",
    widget: "string",
    hint: "For example: Your meal. The slide then shows the choice from every meal builder slide before it.",
  },
];

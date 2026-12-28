import { slideComponents } from "../components.ts";
import { defineSlide } from "../types.ts";
import { mealSummaryCmsFields } from "./cms.ts";
import { mealSummaryFields } from "./schema.ts";

export const mealSummarySlide = defineSlide({
  type: "meal-summary",
  label: "Meal summary: the whole meal chosen on the meal builder slides",
  fields: mealSummaryFields,
  cmsFields: mealSummaryCmsFields,
  loadComponent: slideComponents["meal-summary"],
});

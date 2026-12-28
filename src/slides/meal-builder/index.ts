import { slideComponents } from "../components.ts";
import { defineSlide } from "../types.ts";
import { mealBuilderCmsFields } from "./cms.ts";
import { mealBuilderFields } from "./schema.ts";

export const mealBuilderSlide = defineSlide({
  type: "meal-builder",
  label: "Meal builder: choose one food or drink for a course",
  fields: mealBuilderFields,
  cmsFields: mealBuilderCmsFields,
  loadComponent: slideComponents["meal-builder"],
});

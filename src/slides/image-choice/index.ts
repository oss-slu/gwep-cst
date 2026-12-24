import { slideComponents } from "../components.ts";
import { defineSlide } from "../types.ts";
import { imageChoiceCmsFields } from "./cms.ts";
import { imageChoiceFields } from "./schema.ts";

export const imageChoiceSlide = defineSlide({
  type: "image-choice",
  label: "Picture choice: pick one of several pictures",
  fields: imageChoiceFields,
  cmsFields: imageChoiceCmsFields,
  loadComponent: slideComponents["image-choice"],
});

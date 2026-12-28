import { slideComponents } from "../components.ts";
import { defineSlide } from "../types.ts";
import { dragDropCmsFields } from "./cms.ts";
import { dragDropFields } from "./schema.ts";

export const dragDropSlide = defineSlide({
  type: "drag-drop",
  label: "Sort into groups: move each item to its group",
  fields: dragDropFields,
  cmsFields: dragDropCmsFields,
  loadComponent: slideComponents["drag-drop"],
});

import { slideComponents } from "../components.ts";
import { defineSlide } from "../types.ts";
import { discussionCmsFields } from "./cms.ts";
import { discussionFields } from "./schema.ts";

export const discussionSlide = defineSlide({
  type: "discussion",
  label: "Discussion: a question to talk about",
  fields: discussionFields,
  cmsFields: discussionCmsFields,
  loadComponent: slideComponents["discussion"],
});

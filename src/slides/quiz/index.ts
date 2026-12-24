import { slideComponents } from "../components.ts";
import { defineSlide } from "../types.ts";
import { quizCmsFields } from "./cms.ts";
import { quizFields } from "./schema.ts";

export const quizSlide = defineSlide({
  type: "quiz",
  label: "Quiz: a question with options and a hidden answer",
  fields: quizFields,
  cmsFields: quizCmsFields,
  loadComponent: slideComponents["quiz"],
});

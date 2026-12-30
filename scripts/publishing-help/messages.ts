// Plain-language reasons why Publish is blocked (#80), for GWEP staff. Built
// only from a checked report's codes and places, with the content editor's own
// field labels, never from text the editor's branch wrote. Each message fits
// a GitHub commit status (140 characters).
import type { CmsField } from "../../src/slides/cms-field.ts";
import { slideRegistry } from "../../src/slides/registry.ts";
import { slideEditorFields } from "../cms/config.ts";
import type {
  ContentReportProblem,
  MediaReportProblem,
  ReportProblem,
  SlideRef,
} from "./report.ts";

/** GitHub's limit for a commit status description. */
export const MAX_MESSAGE_LENGTH = 140;

export const READY =
  "All checks passed. You can publish this change in the editor.";
export const RUNNING =
  "The site is checking this change. Wait about 10 minutes, then choose Publish.";
export const NOT_YOUR_CHANGE =
  "This is not caused by your change. Try again later or contact OSS.";

/** The editor fields of each slide type, keyed by type. */
export type FieldsByType = ReadonlyMap<string, readonly CmsField[]>;

/** The registered slide types' editor fields, as staff see them. */
export function registeredFields(): FieldsByType {
  return new Map(
    slideRegistry.modules.map((module) => [
      module.type,
      slideEditorFields(module),
    ]),
  );
}

interface FieldPlace {
  /** The editor's label for the field, such as "Picture description". */
  readonly label: string;
  /** Which item in a list the field is in, counted from 1. */
  readonly item?: number;
}

/**
 * Finds the editor label for a field path inside a slide, such as
 * "image.alt" or "sounds[1].description". Undefined if the path does not
 * match the slide type's fields.
 */
export function fieldPlace(
  fields: readonly CmsField[],
  path: string,
): FieldPlace | undefined {
  let current = fields;
  let found: FieldPlace | undefined;
  let item: number | undefined;
  for (const segment of path.split(".")) {
    const match = /^([A-Za-z]+)(?:\[(\d+)\])?$/.exec(segment);
    if (match === null) return undefined;
    const field = current.find((candidate) => candidate.name === match[1]);
    if (field === undefined) return undefined;
    if (match[2] !== undefined) item = Number(match[2]) + 1;
    found = { label: field.label, ...(item === undefined ? {} : { item }) };
    current = "fields" in field ? field.fields : [];
  }
  return found;
}

/** "Slide 7 (landmark-state)", with the slide id shortened if very long. */
function slideName(slide: SlideRef, item?: number): string {
  const id =
    slide.id === undefined
      ? ""
      : ` (${slide.id.length > 30 ? `${slide.id.slice(0, 29)}…` : slide.id})`;
  const where = item === undefined ? "" : `, item ${String(item)}`;
  return `Slide ${String(slide.number)}${id}${where}`;
}

function contentMessage(
  problem: ContentReportProblem,
  fieldsByType: FieldsByType,
): string {
  if (problem.code === "session-details")
    return "The session's name, number or title was changed outside the editor. Contact OSS.";
  if (problem.code === "unreadable")
    return "The session file could not be read. Contact OSS.";
  if (problem.slide === undefined)
    return "Something in this session is not filled in correctly. Contact OSS.";

  const fields =
    problem.slide.type === undefined
      ? undefined
      : fieldsByType.get(problem.slide.type);
  const place =
    fields === undefined || problem.field === undefined
      ? undefined
      : fieldPlace(fields, problem.field);
  const where = slideName(problem.slide, place?.item);

  switch (problem.code) {
    case "picture-description":
      return `${where}: describe the picture in “Picture description”, or switch on “Decorative picture”.`;
    case "decorative-description":
      return `${where}: a decorative picture must have an empty “Picture description”.`;
    case "slide-id":
      return `${where}: “Slide id” must use lowercase letters, digits and hyphens, and be used only once.`;
    case "slide-level":
      return `${where}: check “Level”. The order is Level 1, then 2, then 3, with Every level slides before or after them.`;
    case "picture-file":
      return `${where}: the picture could not be read. Upload it again as a JPEG, PNG or WebP photo.`;
    case "field":
      return place === undefined
        ? `${where}: something on this slide is not filled in correctly. Contact OSS if you cannot find it.`
        : `${where}: check “${place.label}”. It may be empty, too long or not filled in correctly.`;
  }
}

function mediaMessage(problem: MediaReportProblem): string {
  const picture = problem.media === "picture";
  const thing = picture ? "picture" : "sound";
  // A file no slide uses is fixed by removing it, whatever is wrong with it.
  if (problem.slide === undefined)
    return `The ${thing} ${problem.name ?? "file"} is not used on any slide and cannot be published as it is. Ask OSS to remove it.`;
  const where = `${slideName(problem.slide)}: the ${thing}`;
  switch (problem.code) {
    case "too-large":
      return `${where} is larger than ${picture ? "2" : "5"} MB. Make it smaller and upload it again.`;
    case "too-many-pixels":
      return `${where} has too many pixels. Use a smaller photo and upload it again.`;
    case "wrong-type":
      return picture
        ? `${where} is not a usable picture. Upload a JPEG, PNG or WebP photo.`
        : `${where} is not a usable sound. Upload an MP3, M4A or OGG file.`;
    case "unreadable":
      return `${where} is damaged or cannot be read. Upload it again.`;
    case "sound-format":
      return `${where} must be a single sound track, with no picture inside it. Save it again as an MP3 and upload it.`;
    case "sound-too-long":
      return `${where} is longer than 1 minute. Use a shorter clip and upload it again.`;
    case "sound-silent":
      return `${where} is silent. Check the recording and upload it again.`;
    case "sound-loudness":
      return `${where} could not be made the standard loudness. Send the sound to OSS.`;
    case "missing-file":
      return `${where} file is missing. Upload it again.`;
  }
}

/** Shortens a message to fit a commit status, ending with "…" if cut. */
export function fitStatus(message: string): string {
  return message.length <= MAX_MESSAGE_LENGTH
    ? message
    : `${message.slice(0, MAX_MESSAGE_LENGTH - 1)}…`;
}

/** The plain-language reason for one problem, at most 140 characters. */
export function describeProblem(
  problem: ReportProblem,
  fieldsByType: FieldsByType,
): string {
  return fitStatus(
    problem.kind === "content"
      ? contentMessage(problem, fieldsByType)
      : mediaMessage(problem),
  );
}

// What validate-content found, as publishing report entries (#80): codes and
// places only. The messages staff read are built from these by main's code.
import type { ContentProblem } from "../../src/content/validate.ts";
import { slidePlace, valueAt } from "./places.ts";
import type { ContentCode, ContentReportProblem } from "./report.ts";

/** Session fields set by the developers, which staff cannot change. */
const SESSION_FIELDS = new Set(["slug", "number", "title"]);

export interface ContentProblemSource {
  /** The session file's data as read, even if it failed its checks. */
  readonly sessionData: unknown;
  /** True for content/catalog.json, which only the developers change. */
  readonly catalog?: boolean;
  /** True for a problem found by resolvePictures (scripts/media/pictures.ts). */
  readonly picture?: boolean;
}

function slideCode(
  field: string | undefined,
  path: string,
  source: ContentProblemSource,
): ContentCode {
  // A picture problem at "…src" is a file that cannot be read; the others
  // are size fields only the developers write.
  if (
    source.picture === true &&
    field !== undefined &&
    /(^|\.)src$/.test(field)
  )
    return "picture-file";
  if (field === "id") return "slide-id";
  if (field === "level") return "slide-level";
  if (field !== undefined && /(^|\.)alt$/.test(field)) {
    const picture = valueAt(source.sessionData, path.replace(/\.alt$/, ""));
    const decorative =
      typeof picture === "object" &&
      picture !== null &&
      (picture as { decorative?: unknown }).decorative === true;
    return decorative ? "decorative-description" : "picture-description";
  }
  return "field";
}

export function contentReportProblem(
  problem: ContentProblem,
  source: ContentProblemSource,
): ContentReportProblem {
  if (source.catalog === true || SESSION_FIELDS.has(problem.path))
    return { kind: "content", code: "session-details" };
  if (problem.path === "") return { kind: "content", code: "unreadable" };
  const place = slidePlace(source.sessionData, problem.path);
  if (place === undefined) return { kind: "content", code: "field" };
  return {
    kind: "content",
    code: slideCode(place.field, problem.path, source),
    slide: place.slide,
    ...(place.field === undefined ? {} : { field: place.field }),
  };
}

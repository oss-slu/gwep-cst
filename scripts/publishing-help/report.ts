// The publishing report (#80): what the content and media checks found on an
// editor's change, as codes and places only, never free text. The checks
// write it on the editor's branch; the "Publishing help" workflow reads it
// with main's code and turns it into plain language. Because the branch's
// code wrote it, the reader treats it as untrusted: strict schema, size cap,
// short patterns, and an unknown value rejects the whole report.
import { z } from "zod/mini";

/** Problems in a session file, found by validate-content. */
export const CONTENT_CODES = [
  /** A field on a slide is empty, too long or in the wrong form. */
  "field",
  /** A picture has no description and is not marked decorative. */
  "picture-description",
  /** A decorative picture has a description. */
  "decorative-description",
  /** A slide id is in the wrong form or used twice. */
  "slide-id",
  /** A slide's level is out of order, or not 1, 2 or 3 (#132). */
  "slide-level",
  /** A picture file named by the session cannot be read as a picture. */
  "picture-file",
  /** The name, number or title, or the catalog: set by the developers. */
  "session-details",
  /** The session file cannot be read at all. */
  "unreadable",
] as const;

/** Problems in a picture or sound file, found by validate-media. */
export const MEDIA_CODES = [
  "too-large",
  "too-many-pixels",
  "wrong-type",
  "unreadable",
  "sound-format",
  "sound-too-long",
  "sound-silent",
  "sound-loudness",
  "missing-file",
] as const;

export type ContentCode = (typeof CONTENT_CODES)[number];
export type MediaCode = (typeof MEDIA_CODES)[number];

/** The largest report accepted, in bytes; a real one is far smaller. */
export const MAX_REPORT_BYTES = 64_000;
/** At most this many problems are kept from a report. */
export const MAX_PROBLEMS = 200;

const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const slideSchema = z.strictObject({
  /** Position in the session, counted from 1. */
  number: z.number().check(z.int(), z.minimum(1), z.maximum(999)),
  id: z.optional(z.string().check(z.maxLength(60), z.regex(KEBAB_CASE))),
  type: z.optional(z.string().check(z.maxLength(40), z.regex(KEBAB_CASE))),
});

/** A field inside a slide, such as "image.alt" or "sounds[1].description". */
const FIELD_PATH =
  /^[A-Za-z]+(?:\[\d{1,3}\])?(?:\.[A-Za-z]+(?:\[\d{1,3}\])?)*$/;

const contentProblemSchema = z.strictObject({
  kind: z.literal("content"),
  code: z.enum(CONTENT_CODES),
  slide: z.optional(slideSchema),
  field: z.optional(z.string().check(z.maxLength(80), z.regex(FIELD_PATH))),
});

const mediaProblemSchema = z.strictObject({
  kind: z.literal("media"),
  code: z.enum(MEDIA_CODES),
  media: z.enum(["picture", "sound"]),
  /** The slide that uses the file, when one does. */
  slide: z.optional(slideSchema),
  /** The file's name without its folder, for a file no slide uses. */
  name: z.optional(
    z
      .string()
      .check(z.maxLength(80), z.regex(/^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/)),
  ),
});

export const reportSchema = z.strictObject({
  version: z.literal(1),
  problems: z
    .array(z.union([contentProblemSchema, mediaProblemSchema]))
    .check(z.maxLength(MAX_PROBLEMS)),
});

export type Report = z.output<typeof reportSchema>;
export type ReportProblem = Report["problems"][number];
export type ContentReportProblem = Extract<ReportProblem, { kind: "content" }>;
export type MediaReportProblem = Extract<ReportProblem, { kind: "media" }>;
export type SlideRef = NonNullable<ReportProblem["slide"]>;

/**
 * Reads a report written on an editor's branch. Returns undefined for one
 * that is too large, not JSON, or not exactly in the expected shape.
 */
export function parseReport(text: string): Report | undefined {
  if (new TextEncoder().encode(text).length > MAX_REPORT_BYTES)
    return undefined;
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return undefined;
  }
  const result = reportSchema.safeParse(data);
  return result.success ? result.data : undefined;
}

/** Joins the parts the two checks wrote into one report. */
export function mergeReports(parts: readonly Report[]): Report {
  return {
    version: 1,
    problems: parts.flatMap((part) => part.problems).slice(0, MAX_PROBLEMS),
  };
}

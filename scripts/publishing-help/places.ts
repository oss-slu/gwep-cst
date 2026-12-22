// Turns a problem's place in a session file, such as "slides[6].image.alt",
// into the slide staff know (number, id, type) and the field inside it, for
// the publishing report (#80). Reads the session's raw data, so it works on
// content that failed its checks.
import type { SlideRef } from "./report.ts";

const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SLIDE_PATH = /^slides\[(\d+)\](?:\.(.+))?$/;
const FIELD_PATH =
  /^[A-Za-z]+(?:\[\d{1,3}\])?(?:\.[A-Za-z]+(?:\[\d{1,3}\])?)*$/;

export interface SlidePlace {
  readonly slide: SlideRef;
  /** The field inside the slide, such as "image.alt"; none for the whole slide. */
  readonly field?: string;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function kebabText(value: unknown, max: number): string | undefined {
  return typeof value === "string" &&
    value.length <= max &&
    KEBAB_CASE.test(value)
    ? value
    : undefined;
}

/** The slide and field a path in a session file points at, if it is on a slide. */
export function slidePlace(
  sessionData: unknown,
  path: string,
): SlidePlace | undefined {
  const match = SLIDE_PATH.exec(path);
  if (match === null) return undefined;
  const index = Number(match[1]);
  const slides = record(sessionData)?.slides;
  const raw = Array.isArray(slides) ? record(slides[index]) : undefined;
  const id = kebabText(raw?.id, 60);
  const type = kebabText(raw?.type, 40);
  const slide: SlideRef = {
    number: Math.min(index + 1, 999),
    ...(id === undefined ? {} : { id }),
    ...(type === undefined ? {} : { type }),
  };
  const field = match[2];
  return field !== undefined && field.length <= 80 && FIELD_PATH.test(field)
    ? { slide, field }
    : { slide };
}

/** The value at a field path inside a slide, such as "image" in "image.alt". */
export function valueAt(sessionData: unknown, path: string): unknown {
  let current: unknown = sessionData;
  for (const part of path.match(/[A-Za-z]+|\d+/g) ?? []) {
    if (Array.isArray(current) && /^\d+$/.test(part))
      current = current[Number(part)];
    else current = record(current)?.[part];
    if (current === undefined) return undefined;
  }
  return current;
}

import type { Level } from "../content/schema.ts";

/**
 * The level a slide is shown at (#131): a level slide's own level, and for a
 * slide every level shares, the level the address names if the session has
 * it, otherwise the session's first level. Undefined in a session without
 * levels.
 */
export function shownLevel(
  levels: readonly Level[],
  slide: { readonly level?: Level },
  search: string,
): Level | undefined {
  if (levels.length === 0) return undefined;
  if (slide.level !== undefined) return slide.level;
  const named = new URLSearchParams(search).get("level");
  return levels.find((level) => String(level) === named) ?? levels[0];
}

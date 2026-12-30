import site from "../../content/site.json" with { type: "json" };
import { levelPath, sessionLevels } from "../../src/content/levels.ts";
import type { Level } from "../../src/content/schema.ts";

/** The parts of a slide the level tests use. */
export interface LevelledSlide {
  readonly id: string;
  readonly level?: Level;
}

/**
 * The player's progress line for a slide (#131): its place in the session,
 * or in a session with levels, its place on a level's path. That is the
 * given level, else the slide's own, else the session's first level, as
 * for a link that names no level.
 */
export function positionText(
  slides: readonly LevelledSlide[],
  id: string,
  shownAt?: Level,
): string {
  const slide = slides.find((candidate) => candidate.id === id);
  const level = shownAt ?? slide?.level ?? sessionLevels(slides)[0];
  const path = level === undefined ? slides : levelPath(slides, level);
  const current = String(path.findIndex((other) => other.id === id) + 1);
  const total = String(path.length);
  const template =
    level === undefined
      ? site.ui.player.position
      : site.ui.levels.position.replace("{level}", site.ui.levels.names[level]);
  return template.replace("{current}", current).replace("{total}", total);
}

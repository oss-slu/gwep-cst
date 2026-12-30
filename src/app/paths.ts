// Addresses in the app. Slides are addressed by their stable id from the
// session file, never by position, so links survive reordering.

export const HOME = "/";
/** The content editor (Sveltia CMS), a separate page served by the site. */
export const EDITOR = "/admin/";
export const SESSION_ROUTE = "/sessions/:slug/:slideId?";

export function sessionPath(slug: string): string {
  return `/sessions/${encodeURIComponent(slug)}`;
}

/**
 * A slide's address. In a session with levels it also names the level, so a
 * slide every level shares keeps the group's level through Back, Forward,
 * reload and shared links (#131).
 */
export function slidePath(
  slug: string,
  slideId: string,
  level?: number,
): string {
  const path = `${sessionPath(slug)}/${encodeURIComponent(slideId)}`;
  return level === undefined ? path : `${path}?level=${String(level)}`;
}

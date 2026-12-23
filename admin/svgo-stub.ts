// Stands in for svgo in the editor build. Sveltia CMS loads svgo only to
// shrink SVG uploads when the editor config turns on SVG optimisation, which
// ours does not. svgo bundles libraries with known advisories, so it is left
// out entirely; if Sveltia ever calls this, it keeps the original file.
export function optimize(): never {
  throw new Error("SVG optimisation is not part of this editor.");
}

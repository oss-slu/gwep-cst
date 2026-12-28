/** True when optional slide text has something to show (not absent, empty or only spaces). */
export function hasText(text: string | undefined): text is string {
  return text !== undefined && text.trim() !== "";
}

/**
 * Names used more than once, ignoring case, each listed once: items that
 * are pressed or announced by name must be told apart.
 */
export function repeatedNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const name of names) {
    const key = name.toLocaleLowerCase();
    if (seen.has(key)) twice.add(name);
    seen.add(key);
  }
  return [...twice];
}

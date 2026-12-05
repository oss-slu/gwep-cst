// Checks the pictures in a session just before the editor saves it (#45), so
// staff learn in plain language what to fix instead of the build failing
// later. Picture sizes and smaller copies need no check here: the build reads
// them from the file. validate-content and validate-media stay the backstop
// in CI.
import type { NoticeText } from "./messages.ts";

// Pictures the site can use: /media/<folder>/<file>.<jpg|jpeg|png|webp|avif>,
// the rule in src/content/schema.ts.
const USABLE =
  /^\/media\/[a-z0-9]+(?:-[a-z0-9]+)*\/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*\.(?:jpe?g|png|webp|avif)$/;
const SOUND = /\.(?:mp3|m4a|ogg)$/i;

interface Slide {
  readonly id?: unknown;
  readonly [key: string]: unknown;
}

/** Every picture in a slide: an object with a src that is not a sound. */
function picturesIn(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.flatMap(picturesIn);
  if (typeof value !== "object" || value === null) return [];
  const record = value as Record<string, unknown>;
  if (typeof record.src === "string" && !SOUND.test(record.src)) {
    return [record];
  }
  return Object.values(record).flatMap(picturesIn);
}

function fileName(src: string): string {
  return src.slice(src.lastIndexOf("/") + 1) || src;
}

function problemWith(
  picture: Record<string, unknown>,
  where: string,
  missing: ReadonlySet<string>,
): string | undefined {
  const src = String(picture.src);
  if (!USABLE.test(src)) {
    return `${where}: “${fileName(src)}” cannot be used as a picture. Choose Replace and upload a JPEG, PNG, WebP or iPhone photo.`;
  }
  if (missing.has(src)) {
    return `${where}: the picture file “${fileName(src)}” is missing. Choose Replace and upload the picture again.`;
  }
  const alt = typeof picture.alt === "string" ? picture.alt : "";
  if (picture.decorative === true) {
    return alt === ""
      ? undefined
      : `${where}: a decorative picture has no description. Clear the picture description, or untick “Decorative picture”.`;
  }
  return alt.trim() === ""
    ? `${where}: add a picture description for people who cannot see it, or tick “Decorative picture” if it adds nothing to the slide.`
    : undefined;
}

/** The picture paths (/media/...) in a session's slides. */
export function picturePaths(session: unknown): string[] {
  const slides = (session as { slides?: unknown } | null)?.slides;
  return Array.isArray(slides)
    ? picturesIn(slides).map((picture) => String(picture.src))
    : [];
}

/**
 * One plain sentence per picture that cannot be saved as it is. `missing`
 * holds picture paths whose files are known to be gone (missingPictures).
 */
export function picturesToFix(
  session: unknown,
  missing: ReadonlySet<string> = new Set(),
): string[] {
  const slides = (session as { slides?: unknown } | null)?.slides;
  if (!Array.isArray(slides)) return [];
  return (slides as Slide[]).flatMap((slide, index) => {
    const where = `Slide ${String(index + 1)}${typeof slide.id === "string" && slide.id !== "" ? ` (${slide.id})` : ""}`;
    return picturesIn(slide).flatMap((picture) => {
      const problem = problemWith(picture, where, missing);
      return problem === undefined ? [] : [problem];
    });
  });
}

/**
 * A file name without folder or extension, in the form the editor saves it
 * (lowercase words joined by hyphens): "My Photo.PNG" and
 * "/media/o/my-photo.webp" both give "my-photo". Uploads are converted to
 * WebP, so only the name, not the extension, links an upload to its path.
 */
export function nameKey(path: string): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const dot = name.lastIndexOf(".");
  return (dot > 0 ? name.slice(0, dot) : name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/**
 * The names (nameKey) of files uploaded on this page so far, through a file
 * chooser or by dropping files, kept up to date as staff upload more.
 */
export function watchUploads(doc: Document): ReadonlySet<string> {
  const names = new Set<string>();
  const add = (files: FileList | null | undefined) => {
    for (const file of files ?? []) names.add(nameKey(file.name));
  };
  doc.addEventListener(
    "change",
    (event) => {
      if (
        event.target instanceof HTMLInputElement &&
        event.target.type === "file"
      ) {
        add(event.target.files);
      }
    },
    true,
  );
  doc.addEventListener(
    "drop",
    (event) => {
      add(event.dataTransfer?.files);
    },
    true,
  );
  return names;
}

async function hasFile(
  folder: FileSystemDirectoryHandle,
  path: string,
): Promise<boolean> {
  const parts = path.split("/").filter(Boolean);
  const name = parts.pop();
  if (name === undefined) return false;
  try {
    let here = folder;
    for (const part of parts) here = await here.getDirectoryHandle(part);
    await here.getFileHandle(name);
    return true;
  } catch {
    return false;
  }
}

/**
 * Pictures about to be saved whose files are gone from the folder. Only
 * pictures the session file on disk already uses are checked: a new path is
 * a fresh upload, which the editor writes during the save. So is a path whose
 * file name matches a file uploaded on this page (`uploaded`, from
 * watchUploads): a missing picture uploaded again under the same name.
 */
export async function missingPictures(
  folder: FileSystemDirectoryHandle,
  entryPath: string,
  session: unknown,
  uploaded: ReadonlySet<string> = new Set(),
): Promise<Set<string>> {
  let saved: unknown;
  try {
    const parts = entryPath.split("/").filter(Boolean);
    const name = parts.pop() ?? "";
    let here = folder;
    for (const part of parts) here = await here.getDirectoryHandle(part);
    saved = JSON.parse(
      await (await (await here.getFileHandle(name)).getFile()).text(),
    );
  } catch {
    return new Set(); // A new or unreadable file: nothing to compare with.
  }
  const before = new Set(picturePaths(saved));
  const missing = new Set<string>();
  for (const src of new Set(picturePaths(session))) {
    if (
      before.has(src) &&
      USABLE.test(src) &&
      !uploaded.has(nameKey(src)) &&
      !(await hasFile(folder, `public${src}`))
    ) {
      missing.add(src);
    }
  }
  return missing;
}

export function pictureNotice(problems: readonly string[]): NoticeText {
  return {
    heading: "Not saved: check the pictures",
    text: "Nothing was saved. Fix the following, then select Save again.",
    steps: problems,
  };
}

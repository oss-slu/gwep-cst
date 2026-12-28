// Pictures in content files give only src, alt and decorative (#45). This
// module adds what the site needs from the picture file itself: its width and
// height, so the page reserves its space while it loads, and the smaller
// copies the build makes for phones and tablets. validate-content and the
// build (scripts/media/media-copies-plugin.ts) both use it, so the checks
// see exactly what the site serves.
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { IMAGE_PATH, PICTURE_COPY_PATH } from "../../src/content/schema.ts";
import {
  IMAGE_EXTENSIONS,
  imageDimensions,
  imageFormatOf,
  type Dimensions,
} from "./rules.ts";
import { cachedCopy } from "./copy-cache.ts";
import { COPY_ENCODING, makePictureCopy } from "./tools.ts";

/** Widths of the smaller copies, kept only when narrower than the picture. */
export const COPY_WIDTHS: readonly number[] = [400, 800, 1600];

/** Fields the build fills in. Content files must not give them. */
const READ_FROM_FILE = ["width", "height", "variants"] as const;

export type SizeOf = (src: string) => Dimensions | undefined;

export interface PictureProblem {
  readonly path: string;
  readonly message: string;
}

/** Copy widths for a picture this wide: only those narrower than it. */
export function copyWidths(width: number): number[] {
  return COPY_WIDTHS.filter((copy) => copy < width);
}

/** Where the build serves a copy: /media/a/b.png at 800 is /media-copies/a/b.png/800.webp. */
export function copySrc(src: string, width: number): string {
  return `/media-copies/${src.slice("/media/".length)}/${String(width)}.webp`;
}

/** The picture and width a copy path stands for, or undefined if it is not one. */
export function parseCopySrc(
  path: string,
): { src: string; width: number } | undefined {
  const match = PICTURE_COPY_PATH.exec(path);
  if (match === null) return undefined;
  const width = Number(match[2]);
  if (!COPY_WIDTHS.includes(width)) return undefined;
  return { src: `/media/${String(match[1])}`, width };
}

function isPicture(record: Record<string, unknown>): record is {
  src: string;
} & Record<string, unknown> {
  return typeof record.src === "string" && IMAGE_PATH.test(record.src);
}

/**
 * Returns `data` with every picture given its size and copies, and a plain
 * description of each picture that cannot be used. A picture is an object
 * whose src is an uploaded picture path; sounds and other objects are left
 * as they are. Pictures with problems are left unchanged.
 */
export function resolvePictures(
  data: unknown,
  sizeOf: SizeOf,
): { data: unknown; problems: PictureProblem[] } {
  const problems: PictureProblem[] = [];

  const visit = (value: unknown, path: string): unknown => {
    if (Array.isArray(value)) {
      return value.map((item, index) =>
        visit(item, `${path}[${String(index)}]`),
      );
    }
    if (typeof value !== "object" || value === null) return value;
    const record = value as Record<string, unknown>;
    const at = (key: string) => (path === "" ? key : `${path}.${key}`);
    if (!isPicture(record)) {
      return Object.fromEntries(
        Object.entries(record).map(([key, item]) => [
          key,
          visit(item, at(key)),
        ]),
      );
    }

    const before = problems.length;
    for (const key of READ_FROM_FILE) {
      if (key in record) {
        problems.push({
          path: at(key),
          message: `Remove "${key}": picture sizes and smaller copies now come from the picture file`,
        });
      }
    }
    const size = sizeOf(record.src);
    if (size === undefined) {
      problems.push({
        path: at("src"),
        message: `${record.src} could not be read as a picture. Upload it again as a JPEG, PNG, WebP or AVIF file`,
      });
    }
    if (size === undefined || problems.length > before) return record;

    const copies = copyWidths(size.width)
      .reverse()
      .map((width) => ({ src: copySrc(record.src, width), width }));
    return {
      ...record,
      width: size.width,
      height: size.height,
      ...(copies.length > 0 && { variants: copies }),
    };
  };

  return { data: visit(data, ""), problems };
}

/** Every smaller copy that resolved data refers to. */
export function copiesIn(data: unknown): { src: string; width: number }[] {
  if (Array.isArray(data)) return data.flatMap(copiesIn);
  if (typeof data !== "object" || data === null) return [];
  return Object.entries(data).flatMap(([key, value]) => {
    if (key === "variants" && Array.isArray(value)) {
      return value.flatMap((entry: unknown) => {
        const copy = parseCopySrc(
          String((entry as { src?: unknown } | null)?.src),
        );
        return copy === undefined ? [] : [copy];
      });
    }
    return copiesIn(value);
  });
}

/** The file under public/ that serves a /media/ path. */
export function publicFile(root: string, src: string): string {
  return join(root, "public", ...src.split("/").filter(Boolean));
}

const sizeCache = new Map<
  string,
  { mtimeMs: number; size: Dimensions | undefined }
>();

/**
 * A picture's size read from its file header under `root`/public, or
 * undefined if it is missing, is not the format its extension says, or has
 * an unreadable header. validate-media reports the details.
 */
export function readPictureSize(
  root: string,
  src: string,
): Dimensions | undefined {
  const file = publicFile(root, src);
  let mtimeMs: number;
  try {
    const stats = statSync(file);
    if (!stats.isFile()) return undefined;
    mtimeMs = stats.mtimeMs;
  } catch {
    return undefined;
  }
  const cached = sizeCache.get(file);
  if (cached?.mtimeMs === mtimeMs) return cached.size;

  const extension = src.slice(src.lastIndexOf(".") + 1).toLowerCase();
  const declared = IMAGE_EXTENSIONS[extension];
  const bytes = readFileSync(file);
  const format = imageFormatOf(bytes.subarray(0, 64));
  const size =
    declared === undefined || format !== declared
      ? undefined
      : imageDimensions(bytes, format);
  const usable =
    size !== undefined && size.width > 0 && size.height > 0 ? size : undefined;
  sizeCache.set(file, { mtimeMs, size: usable });
  return usable;
}

/** A picture's smaller copy, made once per picture contents, width and settings. */
export function pictureCopy(
  root: string,
  src: string,
  width: number,
): Promise<Buffer> {
  const original = publicFile(root, src);
  return cachedCopy({
    root,
    folder: "picture-copies",
    original,
    settings: `${String(width)}\n${COPY_ENCODING}`,
    extension: "webp",
    make: (output) => makePictureCopy(original, width, output),
  });
}

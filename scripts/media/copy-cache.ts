// The cache behind the build's media copies (#45 pictures, #62 sounds).
// Each copy is named by a hash of its original's contents and the settings
// that made it, and kept in node_modules/.cache/<folder>, so an unchanged
// original is never converted again.
import { createHash, randomUUID } from "node:crypto";
import { access, mkdir, readFile, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";

// Copies being made now, by cache file, so requests that arrive together
// share one ffmpeg run instead of racing to write the same file.
const making = new Map<string, Promise<void>>();

/**
 * Makes the cache file: `make` writes a temporary file unique to this
 * attempt, which is then renamed into place in one step. If another process
 * renamed its own copy first, that one is kept; both have the same bytes.
 */
async function makeCached(
  make: (output: string) => Promise<void>,
  cached: string,
): Promise<void> {
  await mkdir(dirname(cached), { recursive: true });
  const partial = `${cached}.${randomUUID()}.partial`;
  try {
    await make(partial);
    await rename(partial, cached);
  } finally {
    await rm(partial, { force: true });
  }
}

export interface CopyRequest {
  /** The project folder; the cache is under its node_modules/.cache. */
  readonly root: string;
  /** The cache's folder name, such as "picture-copies". */
  readonly folder: string;
  /** The original file. */
  readonly original: string;
  /** The settings that make the copy; part of its name. */
  readonly settings: string;
  /** The copy's file extension, such as "webp". */
  readonly extension: string;
  /** Writes the copy of `original` to `output`. */
  readonly make: (output: string) => Promise<void>;
}

/** A copy's file in the cache, made once per original's contents and settings. */
export async function cachedCopyFile(request: CopyRequest): Promise<string> {
  const hash = createHash("sha256")
    .update(await readFile(request.original))
    .update(`\n${request.settings}`)
    .digest("hex");
  const cached = join(
    request.root,
    "node_modules",
    ".cache",
    request.folder,
    `${hash}.${request.extension}`,
  );
  try {
    await access(cached);
    return cached;
  } catch {
    // Not made yet.
  }
  let made = making.get(cached);
  if (made === undefined) {
    made = makeCached(request.make, cached).finally(() => {
      making.delete(cached);
    });
    making.set(cached, made);
  }
  await made;
  return cached;
}

/** A copy's bytes, made once per original's contents and settings. */
export async function cachedCopy(request: CopyRequest): Promise<Buffer> {
  return readFile(await cachedCopyFile(request));
}

// Vite plugin for pictures in session files (#45).
// - Each session file reaches the app with every picture's width, height and
//   smaller copies filled in from the picture file (pictures.ts).
// - The build writes those copies to dist/media-copies/; the dev server makes
//   each one when it is first asked for. Copies are never committed: they are
//   kept between builds in node_modules/.cache/picture-copies, named by the
//   picture's contents, so an unchanged picture is not converted again.
// ffmpeg makes the copies; the build already needs it for validate-media.
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import type { Plugin } from "vite";
import {
  copiesIn,
  parseCopySrc,
  publicFile,
  readPictureSize,
  resolvePictures,
} from "./pictures.ts";
import { COPY_ENCODING, makePictureCopy } from "./tools.ts";

/** Session files, relative to the project: the app's and the test-only build's. */
const SESSION_FILE =
  /^(?:content\/sessions|tests\/fixtures\/requests\/sessions)\/[^/]+\.json$/;

const PARALLEL_COPIES = 4;

// Copies being made now, by cache file, so requests that arrive together
// share one ffmpeg run instead of racing to write the same file.
const making = new Map<string, Promise<void>>();

/**
 * Makes the cache file: ffmpeg writes a temporary file unique to this
 * attempt, which is then renamed into place in one step. If another process
 * renamed its own copy first, that one is kept; both have the same bytes.
 */
async function makeCached(
  original: string,
  width: number,
  cached: string,
): Promise<void> {
  await mkdir(dirname(cached), { recursive: true });
  const partial = `${cached}.${randomUUID()}.partial`;
  try {
    await makePictureCopy(original, width, partial);
    await rename(partial, cached);
  } finally {
    await rm(partial, { force: true });
  }
}

/** A copy's bytes, made once per picture contents, width and settings. */
export async function pictureCopy(
  root: string,
  src: string,
  width: number,
): Promise<Buffer> {
  const original = publicFile(root, src);
  const hash = createHash("sha256")
    .update(await readFile(original))
    .update(`\n${String(width)}\n${COPY_ENCODING}`)
    .digest("hex");
  const cached = join(
    root,
    "node_modules",
    ".cache",
    "picture-copies",
    `${hash}.webp`,
  );
  try {
    return await readFile(cached);
  } catch {
    // Not made yet.
  }
  let made = making.get(cached);
  if (made === undefined) {
    made = makeCached(original, width, cached).finally(() => {
      making.delete(cached);
    });
    making.set(cached, made);
  }
  await made;
  return readFile(cached);
}

export function pictureCopies(): Plugin {
  let root = process.cwd();
  const needed = new Map<string, { src: string; width: number }>();

  return {
    name: "picture-copies",
    // Before Vite's JSON plugin, which turns the file into a module.
    enforce: "pre",
    configResolved(config) {
      root = config.root;
    },
    transform(code, id) {
      const file = id.split("?")[0] ?? id;
      const path = relative(root, file).split(sep).join("/");
      if (!SESSION_FILE.test(path)) return;
      const { data, problems } = resolvePictures(JSON.parse(code), (src) => {
        // Rebuild this session when one of its pictures changes.
        this.addWatchFile(publicFile(root, src));
        return readPictureSize(root, src);
      });
      if (problems.length > 0) {
        this.error(
          `${path} has pictures that cannot be used (npm run validate-content explains each):\n${problems
            .map((problem) => `  ${problem.path}: ${problem.message}`)
            .join("\n")}`,
        );
      }
      for (const copy of copiesIn(data)) {
        needed.set(`${copy.src} ${String(copy.width)}`, copy);
      }
      return { code: JSON.stringify(data), map: null };
    },
    async generateBundle() {
      const queue = [...needed.values()];
      const work = async () => {
        for (let copy = queue.shift(); copy; copy = queue.shift()) {
          const { src, width } = copy;
          this.emitFile({
            type: "asset",
            fileName: `media-copies/${src.slice("/media/".length)}/${String(width)}.webp`,
            source: await pictureCopy(root, src, width),
          });
        }
      };
      await Promise.all(Array.from({ length: PARALLEL_COPIES }, work));
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? "").split("?")[0] ?? "";
        const copy = parseCopySrc(path);
        if (copy === undefined) {
          next();
          return;
        }
        pictureCopy(root, copy.src, copy.width).then(
          (bytes) => {
            response.setHeader("Content-Type", "image/webp");
            response.setHeader("Cache-Control", "no-cache");
            response.end(bytes);
          },
          (error: unknown) => {
            server.config.logger.error(
              `picture-copies: ${error instanceof Error ? error.message : String(error)}`,
            );
            response.statusCode = 404;
            response.end();
          },
        );
      });
    },
  };
}

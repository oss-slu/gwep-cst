// Vite plugin for the media in session files.
// - Pictures (#45): each session file reaches the app with every picture's
//   width, height and smaller copies filled in from the picture file
//   (pictures.ts).
// - Sounds (#62): each sound's src points at a copy at the site's loudness
//   (sounds.ts), so staff can upload a recording as it is.
// The build writes the copies to dist/media-copies/; the dev server makes
// each one when it is first asked for. Copies are never committed: they are
// kept between builds in node_modules/.cache, named by the original's
// contents (copy-cache.ts), so an unchanged file is not converted again.
// ffmpeg makes the copies; the build already needs it for validate-media.
import { relative, sep } from "node:path";
import type { Plugin } from "vite";
import {
  copiesIn,
  copySrc,
  parseCopySrc,
  pictureCopy,
  publicFile,
  readPictureSize,
  resolvePictures,
} from "./pictures.ts";
import {
  parseSoundCopySrc,
  resolveSounds,
  soundCopy,
  soundCopySrc,
} from "./sounds.ts";

/** Session files, relative to the project: the app's and the test-only build's. */
const SESSION_FILE =
  /^(?:content\/sessions|tests\/fixtures\/requests\/sessions)\/[^/]+\.json$/;

const PARALLEL_COPIES = 4;

/** One copy to make: its path on the site, and how to make its bytes. */
interface Copy {
  readonly path: string;
  readonly make: () => Promise<Buffer>;
}

/** The copy a request asks for, if it is one the build makes. */
function requestedCopy(root: string, path: string) {
  const picture = parseCopySrc(path);
  if (picture !== undefined) {
    return {
      type: "image/webp",
      make: () => pictureCopy(root, picture.src, picture.width),
    };
  }
  const sound = parseSoundCopySrc(path);
  if (sound !== undefined) {
    return { type: "audio/mpeg", make: () => soundCopy(root, sound) };
  }
  return undefined;
}

export function mediaCopies(): Plugin {
  let root = process.cwd();
  const needed = new Map<string, Copy>();

  return {
    name: "media-copies",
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
      for (const { src, width } of copiesIn(data)) {
        const copyPath = copySrc(src, width);
        needed.set(copyPath, {
          path: copyPath,
          make: () => pictureCopy(root, src, width),
        });
      }
      const resolved = resolveSounds(data);
      for (const src of resolved.sounds) {
        this.addWatchFile(publicFile(root, src));
        const copyPath = soundCopySrc(src);
        needed.set(copyPath, {
          path: copyPath,
          make: () => soundCopy(root, src),
        });
      }
      return { code: JSON.stringify(resolved.data), map: null };
    },
    async generateBundle() {
      const queue = [...needed.values()];
      const work = async () => {
        for (let copy = queue.shift(); copy; copy = queue.shift()) {
          this.emitFile({
            type: "asset",
            fileName: copy.path.slice(1),
            source: await copy.make(),
          });
        }
      };
      await Promise.all(Array.from({ length: PARALLEL_COPIES }, work));
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? "").split("?")[0] ?? "";
        const copy = requestedCopy(root, path);
        if (copy === undefined) {
          next();
          return;
        }
        copy.make().then(
          (bytes) => {
            response.setHeader("Content-Type", copy.type);
            response.setHeader("Cache-Control", "no-cache");
            response.end(bytes);
          },
          (error: unknown) => {
            server.config.logger.error(
              `media-copies: ${error instanceof Error ? error.message : String(error)}`,
            );
            response.statusCode = 404;
            response.end();
          },
        );
      });
    },
  };
}

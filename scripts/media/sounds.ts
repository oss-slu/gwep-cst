// Sounds in session files (#62): staff upload a recording as it is, and the
// site plays a copy the build makes at one loudness (-16 LUFS), so no clip
// is much quieter than another (AGENTS.md rule 7). The uploaded original
// is never changed; copies are build output, never committed.
import { SOUND_COPY_PATH, SOUND_PATH } from "../../src/content/schema.ts";
import { cachedCopy, cachedCopyFile, type CopyRequest } from "./copy-cache.ts";
import { publicFile } from "./pictures.ts";
import { makeSoundCopy, SOUND_ENCODING } from "./tools.ts";

/** Where the build serves a sound's copy: /media/a/b.m4a is /media-copies/a/b.m4a/sound.mp3. */
export function soundCopySrc(src: string): string {
  return `/media-copies/${src.slice("/media/".length)}/sound.mp3`;
}

/** The uploaded sound a copy's path is for, or undefined if it is not one. */
export function parseSoundCopySrc(path: string): string | undefined {
  const match = SOUND_COPY_PATH.exec(path);
  return match?.[1] === undefined ? undefined : `/media/${match[1]}`;
}

/**
 * The session data with every sound's "src" pointed at its copy, and the
 * uploaded sounds it uses. Anything that is not a sound path is left alone,
 * for the session schema to judge.
 */
export function resolveSounds(data: unknown): {
  readonly data: unknown;
  readonly sounds: readonly string[];
} {
  const sounds = new Set<string>();
  const visit = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(visit);
    if (typeof value !== "object" || value === null) return value;
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => {
        if (
          key === "src" &&
          typeof item === "string" &&
          SOUND_PATH.test(item)
        ) {
          sounds.add(item);
          return [key, soundCopySrc(item)];
        }
        return [key, visit(item)];
      }),
    );
  };
  return { data: visit(data), sounds: [...sounds] };
}

function soundCopyRequest(root: string, src: string): CopyRequest {
  const original = publicFile(root, src);
  return {
    root,
    folder: "sound-copies",
    original,
    settings: SOUND_ENCODING,
    extension: "mp3",
    make: (output) => makeSoundCopy(original, output),
  };
}

/** A sound's copy at the site's loudness, made once per recording. */
export function soundCopy(root: string, src: string): Promise<Buffer> {
  return cachedCopy(soundCopyRequest(root, src));
}

/** The cached file of a sound's copy, for validate-media to measure. */
export function soundCopyFile(root: string, src: string): Promise<string> {
  return cachedCopyFile(soundCopyRequest(root, src));
}

// What validate-media found, as publishing report entries (#80): the problem
// code, whether it is a picture or a sound, and the slide that uses the file.
import { slidePlace } from "./places.ts";
import type { MediaCode, MediaReportProblem } from "./report.ts";

/** One problem with one file under public/media. */
export interface MediaFinding {
  /** The file, such as "public/media/orientation/dog.mp3". */
  readonly file: string;
  readonly code: MediaCode;
}

/** Where a session uses a media file: its data and the "src" path in it. */
export interface MediaUse {
  readonly sessionData: unknown;
  /** Such as "slides[6].image.src". */
  readonly path: string;
}

const PICTURE = /\.(?:jpe?g|png|webp|avif)$/i;
const SAFE_NAME = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/;

function mediaKind(file: string): "picture" | "sound" {
  return PICTURE.test(file) ? "picture" : "sound";
}

export function mediaReportProblem(
  finding: MediaFinding,
  use: MediaUse | undefined,
): MediaReportProblem {
  const place =
    use === undefined ? undefined : slidePlace(use.sessionData, use.path);
  const name = finding.file.split("/").pop() ?? "";
  return {
    kind: "media",
    code: finding.code,
    media: mediaKind(finding.file),
    ...(place === undefined ? {} : { slide: place.slide }),
    ...(place === undefined && name.length <= 80 && SAFE_NAME.test(name)
      ? { name }
      : {}),
  };
}

import { readFileSync } from "node:fs";
import catalog from "../../content/catalog.json" with { type: "json" };
import { slideRegistry } from "../../src/slides/registry.ts";

// What the Orientation session holds right now, read from its content file.
// GWEP staff change this content through the editor, so browser tests find
// the slides they need here (the first Reveal slide, the Sounds slide, ...)
// instead of naming slide numbers, file names or wording. Invalid content is
// refused earlier, by validate-content and validate-media in the checks job.

const SESSION_FILE = "content/sessions/orientation.json";

export interface OrientationPicture {
  readonly src: string;
  readonly alt: string;
  readonly decorative?: boolean;
}

export interface OrientationClip {
  readonly src: string;
  readonly description: string;
}

/** The fields of Orientation's slides that the browser tests use. */
export interface OrientationSlide {
  readonly id: string;
  readonly type: string;
  readonly heading?: string;
  readonly prompt?: string;
  readonly answer?: string;
  readonly image?: OrientationPicture;
  readonly clips?: readonly { readonly sound: OrientationClip }[];
  readonly levels?: readonly { readonly label: string }[];
}

interface OrientationSession {
  readonly slug: string;
  readonly slides: readonly OrientationSlide[];
}

/** One slide, with its position in the session (1 is the first slide). */
export interface PlacedSlide {
  readonly n: number;
  readonly slide: OrientationSlide;
}

/** Orientation's content: the editor tests' demo copy is made from it too. */
export function readOrientation(text = readFileSync(SESSION_FILE, "utf8")) {
  const session = JSON.parse(text) as OrientationSession;
  const slides = session.slides;
  const placed = slides.map((slide, index) => ({ n: index + 1, slide }));

  return {
    slides,
    total: slides.length,
    /** The session's name in the session list. */
    title: sessionTitle(session.slug),
    path: (slide: OrientationSlide) => `/sessions/${session.slug}/${slide.id}`,
    /** The slide at position n (1 is the first slide). */
    at(n: number): OrientationSlide {
      const slide = slides[n - 1];
      if (slide === undefined)
        throw new Error(`Orientation has no slide ${String(n)}`);
      return slide;
    },
    /** Every slide of a type, in order. */
    ofType: (type: string): PlacedSlide[] =>
      placed.filter(({ slide }) => slide.type === type),
    /**
     * The first slide with a described picture whose previous slide has no
     * picture, so the picture is preloaded only from that previous slide.
     */
    firstPictureAfterNone(): PlacedSlide | undefined {
      return placed.find(
        ({ n, slide }) =>
          n > 1 && described(slide.image) && slides[n - 2]?.image === undefined,
      );
    },
    /** Two slides of the same type that are not next to each other. */
    sameTypeApart(): [PlacedSlide, PlacedSlide] | undefined {
      for (const first of placed) {
        const second = placed.find(
          ({ n, slide }) => n > first.n + 1 && slide.type === first.slide.type,
        );
        if (second !== undefined) return [first, second];
      }
      return undefined;
    },
  };
}

export type Orientation = ReturnType<typeof readOrientation>;

/** A picture with a description, so the page shows it as an image. */
export function described(
  picture: OrientationPicture | undefined,
): picture is OrientationPicture {
  return picture !== undefined && picture.decorative !== true;
}

/** The file of a picture or sound under public/media, e.g. orientation/a.png. */
export function mediaFile(src: string): string {
  return src.replace(/^\/media\//, "");
}

/** Requests for a picture or any smaller copy the build made of it. */
export const pictureRequest = (src: string) => (url: URL) =>
  url.pathname === src ||
  url.pathname.startsWith(`/media-copies/${mediaFile(src)}/`);

/** The name the editor shows for a slide type, e.g. "Reveal". */
export function editorTypeName(type: string): string {
  const module = slideRegistry.modules.find(
    (candidate) => candidate.type === type,
  );
  if (module === undefined) throw new Error(`Unknown slide type: ${type}`);
  return module.label.split(/[:(]/)[0]?.trim() ?? module.label;
}

function sessionTitle(slug: string): string {
  const entry = catalog.sessions.find((session) => session.slug === slug);
  if (entry === undefined) throw new Error(`${slug} is not in the catalog`);
  return entry.title;
}

import { z } from "zod/mini";

// Files in src/content import each other with explicit ".ts" extensions so
// that scripts/validate-content.ts can run them directly with Node.

const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function kebabCase(what: string) {
  return z
    .string()
    .check(
      z.regex(
        KEBAB_CASE,
        `${what} must use lowercase letters, digits and single hyphens`,
      ),
    );
}

function requiredText(what: string) {
  return z
    .string()
    .check(z.trim(), z.minLength(1, `${what} must not be empty`));
}

// Media is served from this site only: /media/<folder>/<file>.<ext>.
// No external URLs, no "..", and only the approved file types.
const MEDIA_FILE =
  "[a-z0-9]+(?:-[a-z0-9]+)*/[A-Za-z0-9_-]+(?:\\.[A-Za-z0-9_-]+)*";
const PICTURE_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "avif"] as const;

function mediaPattern(extensions: readonly string[]): RegExp {
  return new RegExp(`^/media/${MEDIA_FILE}\\.(?:${extensions.join("|")})$`);
}

/** A picture uploaded to the site: /media/<folder>/<file>.<jpg|jpeg|png|webp|avif>. */
export const IMAGE_PATH = mediaPattern(PICTURE_EXTENSIONS);

/**
 * A smaller copy the build makes of a picture (scripts/media/pictures.ts):
 * /media-copies/<folder>/<file>.<ext>/<width>.webp. Never uploaded.
 */
export const PICTURE_COPY_PATH = new RegExp(
  `^/media-copies/(${MEDIA_FILE}\\.(?:${PICTURE_EXTENSIONS.join("|")}))/([1-9][0-9]*)\\.webp$`,
);

const SOUND_EXTENSIONS = ["mp3", "m4a", "ogg"] as const;

/** A sound uploaded to the site: /media/<folder>/<file>.<mp3|m4a|ogg>. */
export const SOUND_PATH = mediaPattern(SOUND_EXTENSIONS);

/**
 * The copy of a sound the build makes at the site's loudness
 * (scripts/media/sounds.ts): /media-copies/<folder>/<file>.<ext>/sound.mp3.
 * Never uploaded.
 */
export const SOUND_COPY_PATH = new RegExp(
  `^/media-copies/(${MEDIA_FILE}\\.(?:${SOUND_EXTENSIONS.join("|")}))/sound\\.mp3$`,
);

function mediaPath(kind: string, extensions: readonly string[]) {
  const pattern = mediaPattern(extensions);
  return z
    .string()
    .check(
      z.regex(
        pattern,
        `${kind} path must look like /media/<folder>/<file> and end in .${extensions.join(", .")}`,
      ),
    );
}

const imagePath = mediaPath("Image", PICTURE_EXTENSIONS);

// A smaller copy is one the build made, or (in test fixtures) another
// uploaded picture.
const copyPath = z
  .string()
  .check(
    z.refine(
      (path) => IMAGE_PATH.test(path) || PICTURE_COPY_PATH.test(path),
      "Smaller copy path must be a picture under /media/ or /media-copies/",
    ),
  );

function pixels(what: string) {
  return z
    .number()
    .check(
      z.int(`${what} must be a whole number of pixels`),
      z.minimum(1, `${what} must be more than 0`),
    );
}

/**
 * An image with its accessibility text (AGENTS.md rule 10) and its size in
 * pixels, so the page can reserve its space before it loads. Optional
 * variants are the same picture at other widths, with the same shape, so
 * browsers can pick a smaller file for a smaller screen.
 *
 * Content files give only src, alt and decorative: the build reads width and
 * height from the picture file and adds the smaller copies it makes
 * (scripts/media/pictures.ts), before this schema checks the result.
 * "decorative": false, which the editor writes on every save, means the same
 * as leaving it out.
 */
export const imageSchema = z
  .strictObject({
    src: imagePath,
    alt: z.string(),
    decorative: z.optional(z.boolean()),
    width: pixels("Image width"),
    height: pixels("Image height"),
    variants: z.optional(
      z.array(
        z.strictObject({ src: copyPath, width: pixels("Variant width") }),
      ),
    ),
  })
  .check(
    z.superRefine((image, ctx) => {
      const widths = new Set<number>([image.width]);
      image.variants?.forEach((variant, index) => {
        if (widths.has(variant.width)) {
          ctx.addIssue({
            code: "custom",
            path: ["variants", index, "width"],
            message: `Width ${String(variant.width)} is already used by this image or another variant`,
          });
        }
        widths.add(variant.width);
      });
      const decorative = image.decorative === true;
      if (decorative && image.alt !== "") {
        ctx.addIssue({
          code: "custom",
          path: ["alt"],
          message: "A decorative image must have empty alt text",
        });
      }
      if (!decorative && image.alt.trim() === "") {
        ctx.addIssue({
          code: "custom",
          path: ["alt"],
          message: "Alt text is required unless the image is marked decorative",
        });
      }
    }),
  );

/** A sound clip with the text description every sound needs (AGENTS.md rule 6). */
/**
 * A sound and its description. Content files give the uploaded sound; the
 * build points `src` at the copy it makes at the site's loudness (#62)
 * before this schema checks the session the app loads.
 */
export const audioSchema = z.strictObject({
  src: z
    .string()
    .check(
      z.refine(
        (path) => SOUND_PATH.test(path) || SOUND_COPY_PATH.test(path),
        `Audio path must look like /media/<folder>/<file> and end in .${SOUND_EXTENSIONS.join(", .")}`,
      ),
    ),
  description: requiredText("Audio description"),
});

/**
 * The levels a session comes in (#132): 1 Basic, 2 Intermediate and
 * 3 Advanced. Their names are site text, in content/site.json.
 */
export const LEVELS = [1, 2, 3] as const;
export type Level = (typeof LEVELS)[number];

/**
 * Fields every slide shares. Slide modules add these to their own strict
 * schema through defineSlide() in src/slides/types.ts. A slide with no
 * level is shown at every level, like the welcome and the calendar.
 */
export const baseSlideShape = {
  id: kebabCase("Slide id"),
  notes: z.optional(z.string()),
  level: z.optional(z.literal(LEVELS, "Level must be 1, 2 or 3")),
};

/** Builds the session schema around the slide check of a slide registry. */
export function createSessionSchema<S extends { readonly id: string }>(
  slideSchema: z.ZodMiniType<S>,
) {
  return z
    .strictObject({
      slug: kebabCase("Session slug"),
      number: z.number().check(z.int(), z.minimum(1), z.maximum(14)),
      title: requiredText("Session title"),
      slides: z
        .array(slideSchema)
        .check(z.minLength(1, "A session needs at least one slide")),
    })
    .check(
      z.superRefine((session, ctx) => {
        const seen = new Set<string>();
        session.slides.forEach((slide, index) => {
          if (seen.has(slide.id)) {
            ctx.addIssue({
              code: "custom",
              path: ["slides", index, "id"],
              message: `Slide id "${slide.id}" is used more than once`,
            });
          }
          seen.add(slide.id);
        });
      }),
    );
}

export type SessionSchema<S extends { readonly id: string }> = ReturnType<
  typeof createSessionSchema<S>
>;
export type SessionOf<S extends { readonly id: string }> = z.output<
  SessionSchema<S>
>;

export type Image = z.infer<typeof imageSchema>;
export type Audio = z.infer<typeof audioSchema>;

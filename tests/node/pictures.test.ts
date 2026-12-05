// @vitest-environment node
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { imageSchema } from "../../src/content/schema.ts";
import { pictureCopy } from "../../scripts/media/picture-copies-plugin.ts";
import {
  COPY_WIDTHS,
  copiesIn,
  copySrc,
  copyWidths,
  parseCopySrc,
  readPictureSize,
  resolvePictures,
} from "../../scripts/media/pictures.ts";
import { imageDimensions } from "../../scripts/media/rules.ts";
import { haveMediaTools } from "./media-fixtures.ts";

const sizes: Record<string, { width: number; height: number }> = {
  "/media/o/big.png": { width: 2048, height: 1536 },
  "/media/o/mid.jpg": { width: 1200, height: 900 },
  "/media/o/small.webp": { width: 300, height: 200 },
};
const sizeOf = (src: string) => sizes[src];

describe("copy widths and paths", () => {
  it("keeps only copy widths narrower than the picture", () => {
    expect(COPY_WIDTHS).toEqual([400, 800, 1600]);
    expect(copyWidths(2048)).toEqual([400, 800, 1600]);
    expect(copyWidths(1600)).toEqual([400, 800]);
    expect(copyWidths(1200)).toEqual([400, 800]);
    expect(copyWidths(400)).toEqual([]);
    expect(copyWidths(300)).toEqual([]);
  });

  it("names each copy after its picture and width, and reads the name back", () => {
    const src = "/media/orientation/placeholder-1.png";
    const copy = copySrc(src, 800);
    expect(copy).toBe("/media-copies/orientation/placeholder-1.png/800.webp");
    expect(parseCopySrc(copy)).toEqual({ src, width: 800 });
  });

  it("refuses anything that is not a copy the build makes", () => {
    for (const path of [
      "/media-copies/orientation/a.png/700.webp",
      "/media-copies/orientation/a.png/800.png",
      "/media-copies/orientation/a.gif/800.webp",
      "/media-copies/../secret.png/800.webp",
      "/media-copies/orientation/../../x.png/800.webp",
      "/media-copies/a.png/800.webp",
      "/media/orientation/a.png",
    ]) {
      expect(parseCopySrc(path), path).toBe(undefined);
    }
  });
});

describe("resolvePictures", () => {
  it("adds each picture's size and copies, and leaves everything else alone", () => {
    const data = {
      slug: "o",
      slides: [
        {
          type: "reveal",
          image: {
            src: "/media/o/big.png",
            alt: "A big picture",
            decorative: false,
          },
        },
        { type: "reveal", image: { src: "/media/o/mid.jpg", alt: "Mid" } },
        {
          type: "reveal",
          image: { src: "/media/o/small.webp", alt: "", decorative: true },
        },
        {
          type: "sounds",
          clips: [{ src: "/media/o/a.mp3", description: "A" }],
        },
      ],
    };
    const { data: resolved, problems } = resolvePictures(data, sizeOf);
    expect(problems).toEqual([]);
    expect(resolved).toEqual({
      slug: "o",
      slides: [
        {
          type: "reveal",
          image: {
            src: "/media/o/big.png",
            alt: "A big picture",
            decorative: false,
            width: 2048,
            height: 1536,
            variants: [
              { src: "/media-copies/o/big.png/1600.webp", width: 1600 },
              { src: "/media-copies/o/big.png/800.webp", width: 800 },
              { src: "/media-copies/o/big.png/400.webp", width: 400 },
            ],
          },
        },
        {
          type: "reveal",
          image: {
            src: "/media/o/mid.jpg",
            alt: "Mid",
            width: 1200,
            height: 900,
            variants: [
              { src: "/media-copies/o/mid.jpg/800.webp", width: 800 },
              { src: "/media-copies/o/mid.jpg/400.webp", width: 400 },
            ],
          },
        },
        {
          type: "reveal",
          // Too small for any copy.
          image: {
            src: "/media/o/small.webp",
            alt: "",
            decorative: true,
            width: 300,
            height: 200,
          },
        },
        {
          type: "sounds",
          clips: [{ src: "/media/o/a.mp3", description: "A" }],
        },
      ],
    });
    expect(copiesIn(resolved)).toEqual([
      { src: "/media/o/big.png", width: 1600 },
      { src: "/media/o/big.png", width: 800 },
      { src: "/media/o/big.png", width: 400 },
      { src: "/media/o/mid.jpg", width: 800 },
      { src: "/media/o/mid.jpg", width: 400 },
    ]);
  });

  it("gives what the site's picture schema accepts, decorative: false included", () => {
    const { data } = resolvePictures(
      { src: "/media/o/big.png", alt: "A big picture", decorative: false },
      sizeOf,
    );
    expect(imageSchema.safeParse(data).success).toBe(true);
  });

  it("explains sizes typed by hand and pictures it cannot read, at their paths", () => {
    const image = {
      src: "/media/o/mid.jpg",
      alt: "Mid",
      width: 1,
      height: 1,
      variants: [],
    };
    const missing = { src: "/media/o/missing.png", alt: "Gone" };
    const { data, problems } = resolvePictures(
      { slides: [{ image }, { image: missing }] },
      sizeOf,
    );
    expect(problems).toEqual([
      {
        path: "slides[0].image.width",
        message:
          'Remove "width": picture sizes and smaller copies now come from the picture file',
      },
      {
        path: "slides[0].image.height",
        message:
          'Remove "height": picture sizes and smaller copies now come from the picture file',
      },
      {
        path: "slides[0].image.variants",
        message:
          'Remove "variants": picture sizes and smaller copies now come from the picture file',
      },
      {
        path: "slides[1].image.src",
        message:
          "/media/o/missing.png could not be read as a picture. Upload it again as a JPEG, PNG, WebP or AVIF file",
      },
    ]);
    // Pictures with problems are left as they were.
    expect(data).toEqual({ slides: [{ image }, { image: missing }] });
  });
});

describe("readPictureSize", () => {
  let root: string;
  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "pictures-"));
    await mkdir(join(root, "public/media/o"), { recursive: true });
    // A real 1200 x 900 placeholder from the repository.
    await writeFile(
      join(root, "public/media/o/a.png"),
      await readFile("public/media/orientation/placeholder-1.png"),
    );
    // PNG bytes behind a .jpg name.
    await writeFile(
      join(root, "public/media/o/wrong.jpg"),
      await readFile("public/media/orientation/placeholder-1.png"),
    );
  });
  afterAll(() => rm(root, { recursive: true, force: true }));

  it("reads a picture's size from its header", () => {
    expect(readPictureSize(root, "/media/o/a.png")).toEqual({
      width: 1200,
      height: 900,
    });
  });

  it("gives nothing for a missing file or one whose contents do not match its name", () => {
    expect(readPictureSize(root, "/media/o/none.png")).toBe(undefined);
    expect(readPictureSize(root, "/media/o/wrong.jpg")).toBe(undefined);
  });
});

// Making copies needs ffmpeg, as the build does. CI installs it, so there a
// missing tool fails the run; elsewhere these tests are skipped with a note.
const tools = await haveMediaTools();
const required = process.env.CI !== undefined;
if (!tools && !required) {
  console.warn("pictures tests: ffmpeg not on PATH; skipping the copy tests");
}

describe.skipIf(!tools && !required)("pictureCopy", () => {
  let root: string;
  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "picture-copies-"));
    await mkdir(join(root, "public/media/o"), { recursive: true });
    await writeFile(
      join(root, "public/media/o/a.png"),
      await readFile("public/media/orientation/placeholder-1.png"),
    );
  });
  afterAll(() => rm(root, { recursive: true, force: true }));

  it("makes a WebP copy at the width asked, with the picture's shape, and reuses it", async () => {
    const copy = await pictureCopy(root, "/media/o/a.png", 400);
    expect(copy.subarray(8, 12).toString("latin1")).toBe("WEBP");
    expect(imageDimensions(copy, "webp")).toEqual({ width: 400, height: 300 });

    const cache = join(root, "node_modules/.cache/picture-copies");
    const [made] = await readdir(cache);
    expect(made).toMatch(/^[0-9a-f]{64}\.webp$/);
    // A second request reads the cached file instead of running ffmpeg.
    await writeFile(join(cache, String(made)), "cached");
    expect((await pictureCopy(root, "/media/o/a.png", 400)).toString()).toBe(
      "cached",
    );
  });

  it("gives every caller a valid copy when many ask for the same new one at once", async () => {
    const copies = await Promise.all(
      Array.from({ length: 8 }, () => pictureCopy(root, "/media/o/a.png", 800)),
    );
    for (const copy of copies) {
      expect(copy.subarray(8, 12).toString("latin1")).toBe("WEBP");
      expect(imageDimensions(copy, "webp")).toEqual({
        width: 800,
        height: 600,
      });
    }
    // No temporary files are left behind.
    const files = await readdir(
      join(root, "node_modules/.cache/picture-copies"),
    );
    expect(files.filter((file) => file.endsWith(".partial"))).toEqual([]);
  });

  it("names a missing picture in its error", async () => {
    await expect(pictureCopy(root, "/media/o/none.png", 400)).rejects.toThrow(
      /none\.png/,
    );
  });
});

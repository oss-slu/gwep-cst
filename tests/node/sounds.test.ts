// Sound copies at the site's loudness (#62): their addresses, the session
// data the app gets, and the cached copy itself, made with real ffmpeg.
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  parseSoundCopySrc,
  resolveSounds,
  soundCopy,
  soundCopyFile,
  soundCopySrc,
} from "../../scripts/media/sounds.ts";
import { measureLoudness, probeAudio } from "../../scripts/media/tools.ts";
import { audioSchema } from "../../src/content/schema.ts";
import { audio, haveMediaTools, MP3, tone } from "./media-fixtures.ts";

const tools = await haveMediaTools();
const required = process.env.CI === "true";

describe("sound copy paths", () => {
  it("names each copy after its sound, and reads the name back", () => {
    expect(soundCopySrc("/media/food/kettle.m4a")).toBe(
      "/media-copies/food/kettle.m4a/sound.mp3",
    );
    expect(parseSoundCopySrc("/media-copies/food/kettle.m4a/sound.mp3")).toBe(
      "/media/food/kettle.m4a",
    );
  });

  it("refuses anything that is not a sound copy the build makes", () => {
    for (const path of [
      "/media-copies/food/kettle.m4a/other.mp3",
      "/media-copies/food/kettle.wav/sound.mp3",
      "/media-copies/../secret.mp3/sound.mp3",
      "/media-copies/food/photo.png/800.webp",
      "/media/food/kettle.mp3",
    ]) {
      expect(parseSoundCopySrc(path), path).toBeUndefined();
    }
  });

  it("are accepted by the site's sound schema, as uploads are", () => {
    const check = (src: string) =>
      audioSchema.safeParse({ src, description: "A kettle" }).success;
    expect(check("/media/food/kettle.ogg")).toBe(true);
    expect(check(soundCopySrc("/media/food/kettle.ogg"))).toBe(true);
    expect(check("/media-copies/food/kettle.ogg/800.webp")).toBe(false);
    expect(check("https://example.com/kettle.mp3")).toBe(false);
  });
});

describe("resolveSounds", () => {
  it("points every sound at its copy, lists each once, and leaves everything else alone", () => {
    const session = {
      slug: "food",
      slides: [
        {
          type: "sounds",
          clips: [
            { sound: { src: "/media/food/kettle.m4a", description: "Kettle" } },
            { sound: { src: "/media/food/bell.mp3", description: "Bell" } },
            { sound: { src: "/media/food/kettle.m4a", description: "Again" } },
          ],
        },
        { type: "reveal", image: { src: "/media/food/photo.png", alt: "" } },
        { type: "sounds", clips: [{ sound: { src: "kettle.mp3" } }] },
      ],
    };
    const { data, sounds } = resolveSounds(session);
    expect(sounds).toEqual(["/media/food/kettle.m4a", "/media/food/bell.mp3"]);
    expect(data).toEqual({
      slug: "food",
      slides: [
        {
          type: "sounds",
          clips: [
            {
              sound: {
                src: "/media-copies/food/kettle.m4a/sound.mp3",
                description: "Kettle",
              },
            },
            {
              sound: {
                src: "/media-copies/food/bell.mp3/sound.mp3",
                description: "Bell",
              },
            },
            {
              sound: {
                src: "/media-copies/food/kettle.m4a/sound.mp3",
                description: "Again",
              },
            },
          ],
        },
        { type: "reveal", image: { src: "/media/food/photo.png", alt: "" } },
        // Not a valid sound path: left for the session schema to reject.
        { type: "sounds", clips: [{ sound: { src: "kettle.mp3" } }] },
      ],
    });
    // The session data passed in is not changed.
    expect(session.slides[0]?.clips?.[0]?.sound.src).toBe(
      "/media/food/kettle.m4a",
    );
  });
});

describe.skipIf(!tools && !required)("soundCopy", () => {
  let root = "";
  beforeAll(async () => {
    root = await mkdtemp(join(tmpdir(), "sound-copy-"));
    await mkdir(join(root, "public/media/o"), { recursive: true });
    // A quiet stereo recording: about -26 LUFS, two channels.
    await audio(join(root, "public/media/o/quiet.mp3"), tone(0.07), MP3, 2);
  }, 60_000);
  afterAll(() => rm(root, { recursive: true, force: true }));

  it("makes a mono MP3 at -16 LUFS with a safe peak, and leaves the upload unchanged", async () => {
    const upload = await readFile(join(root, "public/media/o/quiet.mp3"));
    const before = await measureLoudness(
      join(root, "public/media/o/quiet.mp3"),
    );
    expect(Number(before.integrated)).toBeLessThan(-20);

    const file = await soundCopyFile(root, "/media/o/quiet.mp3");
    const probe = await probeAudio(file);
    expect(probe.container).toBe("mp3");
    expect(probe.streams).toEqual([
      { codecType: "audio", codecName: "mp3", channels: 1 },
    ]);
    const after = await measureLoudness(file);
    expect(Number(after.integrated)).toBeGreaterThanOrEqual(-17);
    expect(Number(after.integrated)).toBeLessThanOrEqual(-15);
    expect(Number(after.truePeak)).toBeLessThanOrEqual(-1);
    expect(await readFile(join(root, "public/media/o/quiet.mp3"))).toEqual(
      upload,
    );
  }, 60_000);

  it("reuses the cached copy, and makes a new one when the sound changes", async () => {
    const cache = join(root, "node_modules/.cache/sound-copies");
    await soundCopy(root, "/media/o/quiet.mp3");
    const [made] = await readdir(cache);
    expect(made).toMatch(/^[0-9a-f]{64}\.mp3$/);
    // A second request reads the cached file instead of running ffmpeg.
    await writeFile(join(cache, String(made)), "cached");
    expect((await soundCopy(root, "/media/o/quiet.mp3")).toString()).toBe(
      "cached",
    );

    await audio(join(root, "public/media/o/quiet.mp3"), tone(0.1), MP3);
    const changed = await soundCopy(root, "/media/o/quiet.mp3");
    expect(changed.toString()).not.toBe("cached");
    expect(await readdir(cache)).toHaveLength(2);
  }, 60_000);

  it("gives every caller the same copy when many ask at once, leaving no temporary files", async () => {
    await audio(join(root, "public/media/o/new.mp3"), tone(0.05), MP3);
    const copies = await Promise.all(
      Array.from({ length: 6 }, () => soundCopy(root, "/media/o/new.mp3")),
    );
    for (const copy of copies) expect(copy).toEqual(copies[0]);
    const files = await readdir(join(root, "node_modules/.cache/sound-copies"));
    expect(files.filter((file) => file.endsWith(".partial"))).toEqual([]);
  }, 60_000);

  it("names a missing sound in its error", async () => {
    await expect(soundCopy(root, "/media/o/none.mp3")).rejects.toThrow(
      /none\.mp3/,
    );
  });
});

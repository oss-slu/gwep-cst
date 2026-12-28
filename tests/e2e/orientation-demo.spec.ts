import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import catalog from "../../content/catalog.json" with { type: "json" };
import site from "../../content/site.json" with { type: "json" };
import { parseSoundCopySrc, soundCopySrc } from "../../scripts/media/sounds.ts";
import { startLevel } from "../../src/slides/weather/schema.ts";
import {
  described,
  pictureRequest,
  readOrientation,
  type OrientationSlide,
} from "./orientation-content.ts";

// The Orientation session end to end, on the production build, with its
// real media from public/media/orientation/. GWEP staff edit this content,
// so the tests read the slides, pictures, sounds and wording from the
// content file (orientation-content.ts) and check how the player behaves.
const { ui } = site;
const orientation = readOrientation();
const { total } = orientation;
const path = (slide: OrientationSlide) => orientation.path(slide);
const firstOf = (type: string) => orientation.ofType(type)[0];

async function expectSlide(page: Page, n: number) {
  await expect(page).toHaveURL(path(orientation.at(n)));
  await expect(page.locator(".player__position")).toHaveText(
    `Slide ${String(n)} of ${String(total)}`,
  );
  await expect(page.locator(".player__slide .slide")).toBeVisible();
}

async function expectNoBlockingAxe(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(
    results.violations.filter(
      (violation) =>
        violation.impact === "serious" || violation.impact === "critical",
    ),
  ).toEqual([]);
}

/** Records every audio element the page creates, as in sounds.spec.ts. */
async function trackAudio(page: Page) {
  await page.addInitScript(() => {
    const NativeAudio = window.Audio;
    const created: HTMLAudioElement[] = [];
    class TrackedAudio extends NativeAudio {
      constructor(src?: string) {
        super(src);
        created.push(this);
      }
    }
    Object.assign(window, { Audio: TrackedAudio, createdAudio: created });
  });
}

function audioElements(page: Page) {
  return page.evaluate(() =>
    (
      window as unknown as { createdAudio: HTMLAudioElement[] }
    ).createdAudio.map((element) => ({
      src: element.getAttribute("src"),
      playing: !element.paused && element.currentTime > 0,
      released: element.paused && !element.hasAttribute("src"),
    })),
  );
}

/**
 * Media requests (pictures and sounds) the page makes. A smaller copy the
 * build made (/media-copies/<folder>/<file>/<width>.webp) is recorded as the
 * picture it was made from.
 */
function recordMedia(page: Page) {
  const requests: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/media/")) requests.push(pathname);
    const copy = /^\/media-copies\/(.+)\/\d+\.webp$/.exec(pathname);
    if (copy !== null) requests.push(`/media/${String(copy[1])}`);
    // The site plays a copy of each sound at one loudness (#62).
    if (parseSoundCopySrc(pathname) !== undefined) requests.push(pathname);
  });
  return requests;
}

test("the session list opens every slide in order, one at a time", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: orientation.title }).click();
  for (let n = 1; n <= total; n += 1) {
    await expectSlide(page, n);
    await expect(page.locator(".slide")).toHaveCount(1);
    const { type, clips } = orientation.at(n);
    const slide = page.locator(".player__slide");
    if (type === "weather")
      await expect(slide.getByRole("slider")).toBeVisible();
    if (type === "sounds")
      await expect(
        slide.getByRole("button", { name: ui.slides.sound.play }),
      ).toHaveCount(clips?.length ?? 0);
    if (type === "reveal")
      await expect(
        slide.getByRole("button", { name: ui.slides.reveal.show }),
      ).toBeVisible();
    if (type.startsWith("calendar"))
      await expect(slide.locator(".calendar__value")).toBeVisible();
    if (n < total) await page.keyboard.press("ArrowRight");
  }
});

test("each slide id opens directly", async ({ page }) => {
  for (const [index, slide] of orientation.slides.entries()) {
    await page.goto(path(slide));
    await expectSlide(page, index + 1);
  }
});

test("every Reveal slide shows its question and picture, and its answer only after Reveal", async ({
  page,
}) => {
  const reveals = orientation.ofType("reveal");
  test.skip(reveals.length === 0, "Orientation has no Reveal slide");
  for (const [index, { n, slide: content }] of reveals.entries()) {
    await page.goto(path(content));
    await expectSlide(page, n);
    const slide = page.locator(".player__slide");
    await expect(slide.getByRole("heading", { level: 2 })).toHaveText(
      content.prompt ?? "",
    );
    const picture = slide.locator("img");
    await expect(picture).toBeVisible();
    await expect(picture).toHaveAttribute(
      "alt",
      described(content.image) ? content.image.alt : "",
    );
    const source = await picture.evaluate(
      (image: HTMLImageElement) => image.currentSrc,
    );
    expect(pictureRequest(content.image?.src ?? "")(new URL(source))).toBe(
      true,
    );
    const answer = slide.getByText(content.answer ?? "", { exact: true });
    await expect(answer).toHaveCount(0);
    await slide
      .getByRole("button", { name: ui.slides.reveal.show })
      .press("Enter");
    await expect(answer).toBeVisible();
    if (index === 0) await expectNoBlockingAxe(page);
  }
});

test("every sound has its description and plays only on request", async ({
  page,
}) => {
  const sounds = firstOf("sounds");
  test.skip(sounds === undefined, "Orientation has no Sounds slide");
  const n = sounds?.n ?? 0;
  const clips = (sounds?.slide.clips ?? []).map(({ sound }) => sound);
  await trackAudio(page);
  const media = recordMedia(page);
  await page.goto("/");
  await page.getByRole("link", { name: orientation.title }).click();
  for (let step = 1; step < n; step += 1) {
    await expectSlide(page, step);
    await page.keyboard.press("ArrowRight");
  }
  await expectSlide(page, n);
  await page.waitForLoadState("networkidle");
  // Walking to the Sounds slide downloaded no audio, and none is playing.
  expect(media.filter((file) => file.endsWith(".mp3"))).toEqual([]);
  expect(await audioElements(page)).toEqual([]);
  for (const { description } of clips) {
    await expect(page.getByText(description, { exact: true })).toBeVisible();
  }

  const first = page
    .getByRole("listitem")
    .filter({ hasText: clips[0]?.description ?? "" })
    .getByRole("button");
  await first.press("Enter");
  await expect
    .poll(async () =>
      (await audioElements(page)).some((element) => element.playing),
    )
    .toBe(true);
  // What plays is the build's copy at the site's loudness, not the upload.
  expect(media.filter((file) => file.endsWith(".mp3"))).toEqual([
    soundCopySrc(clips[0]?.src ?? ""),
  ]);
  await expectNoBlockingAxe(page);

  // Leaving the slide stops the sound and releases the element.
  const last = n === total;
  await page
    .getByRole("button", { name: last ? ui.player.previous : ui.player.next })
    .click();
  await expectSlide(page, last ? n - 1 : n + 1);
  const elements = await audioElements(page);
  expect(elements).toHaveLength(1);
  expect(elements[0]).toMatchObject({ playing: false, released: true });
});

/** The picture file of slide n, if it has one. */
const pictureAt = (n: number) =>
  n <= total ? orientation.at(n).image?.src : undefined;

/**
 * The first slide whose picture is preloaded only from the slide before it,
 * which has no picture.
 */
function pictureAfterNone() {
  const found = orientation.firstPictureAfterNone();
  test.skip(
    found === undefined,
    "Orientation has no picture slide after a slide without a picture",
  );
  const n = found?.n ?? 0;
  return { n, picture: found?.slide.image ?? { src: "", alt: "" } };
}

test("the next slide's picture is preloaded without mounting it, and audio never is", async ({
  page,
}) => {
  const { n, picture } = pictureAfterNone();
  const media = recordMedia(page);
  const requested = (src: string | undefined) =>
    media.some((file) => file === src);
  // A picture two slides ahead is not preloaded yet, unless it is the same file.
  const notYet = (ahead: number, shown: (string | undefined)[]) => {
    const src = pictureAt(ahead);
    if (src !== undefined && !shown.includes(src))
      expect(requested(src), `slide ${String(ahead)}'s picture`).toBe(false);
  };
  await page.goto(path(orientation.at(n - 1)));
  await expectSlide(page, n - 1);
  await expect.poll(() => requested(picture.src)).toBe(true);
  notYet(n + 1, [picture.src]);
  expect(media.filter((file) => file.endsWith(".mp3"))).toEqual([]);
  await expect(page.locator(".slide")).toHaveCount(1);
  await expect(page.locator("img")).toHaveCount(0);

  await page.getByRole("button", { name: ui.player.next }).click();
  await expectSlide(page, n);
  await expect(page.locator(".player__slide img")).toBeVisible();
  const following = pictureAt(n + 1);
  if (following !== undefined)
    await expect.poll(() => requested(following)).toBe(true);
  notYet(n + 2, [picture.src, following]);
});

test("a picture whose preload and load both fail shows Retry, which recovers", async ({
  page,
}) => {
  const { n, picture } = pictureAfterNone();
  let failing = true;
  await page.route(pictureRequest(picture.src), async (route) => {
    if (failing) await route.abort("internetdisconnected");
    else await route.fallback();
  });
  await page.goto(path(orientation.at(n - 1)));
  await page.getByRole("button", { name: ui.player.next }).click();
  await expectSlide(page, n);
  const retry = page.getByRole("button", { name: ui.slides.image.retry });
  await expect(retry).toBeVisible();
  await expect(page.getByText(picture.alt, { exact: true })).toBeVisible();
  await expectNoBlockingAxe(page);

  failing = false;
  await retry.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("img")).toBeVisible();
  await expect(page.getByRole("img")).toBeFocused();
});

test("a picture whose preload failed still loads when its slide opens", async ({
  page,
}) => {
  const { n, picture } = pictureAfterNone();
  let failures = 0;
  await page.route(pictureRequest(picture.src), async (route) => {
    if (failures === 0) {
      failures += 1;
      await route.abort("internetdisconnected");
    } else {
      await route.fallback();
    }
  });
  await page.goto(path(orientation.at(n - 1)));
  await expect.poll(() => failures).toBe(1);
  await page.getByRole("button", { name: ui.player.next }).click();
  await expectSlide(page, n);
  await expect(page.getByRole("img")).toBeVisible();
  await expect(
    page.getByRole("button", { name: ui.slides.image.retry }),
  ).toHaveCount(0);
});

test("a sound that fails offers Try again, which plays it once the file is back", async ({
  page,
}) => {
  const sounds = firstOf("sounds");
  test.skip(sounds === undefined, "Orientation has no Sounds slide");
  const clip = sounds?.slide.clips?.[0]?.sound ?? { src: "", description: "" };
  await trackAudio(page);
  let failing = true;
  // The site plays the build's copy of the sound (#62).
  await page.route(
    (url) => url.pathname === soundCopySrc(clip.src),
    async (route) => {
      if (failing) await route.abort("internetdisconnected");
      else await route.fallback();
    },
  );
  await page.goto(path(sounds?.slide ?? orientation.at(1)));
  const knock = page
    .getByRole("listitem")
    .filter({ hasText: clip.description });
  await knock.getByRole("button").click();
  await expect(knock.getByText(ui.slides.sound.failed)).toBeVisible();
  await expect(knock.getByRole("button")).toHaveAccessibleName(
    ui.slides.sound.retry,
  );
  await expect(knock.getByRole("button")).toBeFocused();

  failing = false;
  await page.keyboard.press("Enter");
  await expect
    .poll(async () =>
      (await audioElements(page)).some((element) => element.playing),
    )
    .toBe(true);
  await expect(knock.getByRole("button")).toHaveAccessibleName(
    ui.slides.sound.stop,
  );
});

test("the whole session works by keyboard alone", async ({ page }) => {
  const weather = firstOf("weather")?.n;
  const reveal = firstOf("reveal")?.n;
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: site.name }),
  ).toBeFocused();
  // Tab through the sessions before Orientation in the list.
  const position = catalog.sessions.findIndex(
    (entry) => entry.slug === "orientation",
  );
  for (let tab = 0; tab <= position; tab += 1) await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: orientation.title }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expectSlide(page, 1);
  for (let n = 2; n <= total; n += 1) {
    await page.keyboard.press("PageDown");
    await expectSlide(page, n);
    const { levels = [], answer = "" } = orientation.at(n);
    if (n === weather) {
      await page.keyboard.press("Tab");
      await expect(page.getByRole("slider")).toBeFocused();
      await page.keyboard.press("ArrowUp");
      await expect(page.getByRole("slider")).toHaveAttribute(
        "aria-valuetext",
        levels[startLevel(levels.length) + 1]?.label ?? "",
      );
      await expectSlide(page, n);
    }
    if (n === reveal) {
      await page.getByRole("button", { name: ui.slides.reveal.show }).focus();
      await page.keyboard.press("Space");
      await expect(page.getByText(answer, { exact: true })).toBeVisible();
    }
  }
  await page.keyboard.press("PageUp");
  await expectSlide(page, total - 1);
});

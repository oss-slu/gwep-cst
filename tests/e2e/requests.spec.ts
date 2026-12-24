import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import site from "../../content/site.json" with { type: "json" };
import { slideRegistry } from "../../src/slides/registry.ts";
import { readOrientation } from "./orientation-content.ts";

// Runs against the test-only request-fixture build (vite.config.ts), which
// holds a second session file, fixture-second, that the catalog does not list.
// The build manifest names the file of each source module, so these tests
// can state exactly which downloads each step needs. Which slide components
// those are follows Orientation's content, which GWEP staff edit.
const ORIGIN = "http://localhost:4177";
const OUT_DIR = "dist-request-fixture";

interface ManifestChunk {
  readonly file: string;
  readonly imports?: readonly string[];
  readonly css?: readonly string[];
}
type Manifest = Readonly<Record<string, ManifestChunk>>;

function readManifest(): Manifest {
  return JSON.parse(
    readFileSync(`${OUT_DIR}/.vite/manifest.json`, "utf8"),
  ) as Manifest;
}

const SOURCES = {
  entry: "index.html",
  player: "src/player/PlayerPage.tsx",
  orientation: "content/sessions/orientation.json",
  second: "tests/fixtures/requests/sessions/fixture-second.json",
} as const;

const orientation = readOrientation();
const { total } = orientation;
/** Every registered slide type. */
const TYPES = slideRegistry.modules.map((module) => module.type);
/** The source of a slide type's component. */
const component = (type: string) => `src/slides/${type}/Component.tsx`;
/** The type of slide n, or undefined past the last slide. */
const typeAt = (n: number) => (n <= total ? orientation.at(n).type : undefined);
const position = (n: number) => `Slide ${String(n)} of ${String(total)}`;

/** The files a module needs: its own, its static imports' and their CSS. */
function filesFor(manifest: Manifest, ...keys: string[]): Set<string> {
  const files = new Set<string>();
  const visit = (key: string) => {
    const chunk = manifest[key];
    if (chunk === undefined) throw new Error(`Not in the manifest: ${key}`);
    if (files.has(chunk.file)) return;
    files.add(chunk.file);
    for (const css of chunk.css ?? []) files.add(css);
    for (const imported of chunk.imports ?? []) visit(imported);
  };
  keys.forEach(visit);
  return files;
}

/** Records every built asset the page requests. */
function recordAssets(page: Page) {
  const requested: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/assets/")) requested.push(pathname.slice(1));
  });
  return {
    /** Assets requested since the last call. */
    take(): Set<string> {
      return new Set(requested.splice(0));
    },
  };
}

function file(manifest: Manifest, key: keyof typeof SOURCES): string {
  return chunkFile(manifest, SOURCES[key]);
}

function chunkFile(manifest: Manifest, source: string): string {
  const chunk = manifest[source];
  if (chunk === undefined) throw new Error(`Not in the manifest: ${source}`);
  return chunk.file;
}

/** Slide components that must not have been downloaded: all but `needed`. */
function expectNoOtherComponents(
  manifest: Manifest,
  requested: ReadonlySet<string>,
  needed: readonly (string | undefined)[],
) {
  for (const type of TYPES.filter((candidate) => !needed.includes(candidate))) {
    expect(requested.has(chunkFile(manifest, component(type))), type).toBe(
      false,
    );
  }
  expect(requested.has(file(manifest, "second")), "second session").toBe(false);
}

test.use({ baseURL: ORIGIN });

test("the build contains a second session that no catalog entry opens", () => {
  const manifest = readManifest();
  const chunk = readFileSync(`${OUT_DIR}/${file(manifest, "second")}`, "utf8");
  expect(chunk).toContain("REQUEST_FIXTURE_SECOND_SESSION");
  expect(file(manifest, "second")).not.toBe(file(manifest, "orientation"));
});

test("each step downloads only what it needs", async ({ page }) => {
  const manifest = readManifest();
  const assets = recordAssets(page);
  const entry = filesFor(manifest, SOURCES.entry);

  // 1. The list: the entry chunk and its CSS only. No player, no schema
  //    library, no session data, no slide components.
  await page.goto("/");
  await expect(
    page.getByRole("link", { name: orientation.title }),
  ).toBeVisible();
  expect(assets.take()).toEqual(entry);

  // 2. Opening Orientation: the player, Orientation's data, the first
  //    slide's component, and the preloaded code of the next slide's.
  //    Nothing further ahead.
  const shown = [typeAt(1), typeAt(2)];
  await page.getByRole("link", { name: orientation.title }).click();
  await expect(page.locator(".player__position")).toHaveText(position(1));
  await expect(page.locator(".player__slide .slide")).toBeVisible();
  await page.waitForLoadState("networkidle");
  const opened = assets.take();
  const expected = new Set(
    [
      ...filesFor(
        manifest,
        SOURCES.player,
        SOURCES.orientation,
        ...shown.flatMap((type) => (type === undefined ? [] : component(type))),
      ),
    ].filter((name) => !entry.has(name)),
  );
  expect(opened).toEqual(expected);
  expectNoOtherComponents(manifest, opened, shown);
  // Preloading never mounts the next slide.
  await expect(page.locator(".slide")).toHaveCount(1);
  test.skip(total < 2, "Orientation has one slide");

  // 3. The next slide was already downloaded; now only the slide after it
  //    is preloaded.
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator(".player__position")).toHaveText(position(2));
  await page.waitForLoadState("networkidle");
  const loaded = new Set([...entry, ...opened]);
  const third = typeAt(3);
  expect(assets.take()).toEqual(
    new Set(
      third === undefined
        ? []
        : [...filesFor(manifest, component(third))].filter(
            (name) => !loaded.has(name),
          ),
    ),
  );

  // 4. Back to the first slide: everything is already downloaded.
  await page.getByRole("button", { name: "Previous" }).click();
  await expect(page.locator(".player__position")).toHaveText(position(1));
  await page.waitForLoadState("networkidle");
  expect(assets.take()).toEqual(new Set());
});

test("a deep link loads the current slide's component, not the first slide's", async ({
  page,
}) => {
  // A slide whose type, and its next slide's, differ from the first slide's.
  const first = typeAt(1);
  const target = orientation.slides.findIndex(
    (slide, index) =>
      index > 0 && slide.type !== first && typeAt(index + 2) !== first,
  );
  test.skip(
    target === -1,
    "every other Orientation slide is a " + String(first),
  );
  const n = target + 1;
  const needed = [typeAt(n), typeAt(n + 1)];
  const manifest = readManifest();
  const assets = recordAssets(page);
  await page.goto(orientation.path(orientation.at(n)));
  await expect(page.locator(".player__position")).toHaveText(position(n));
  await page.waitForLoadState("networkidle");
  const requested = assets.take();
  // The slide's own component and the next slide's, preloaded; nothing else.
  for (const type of needed) {
    if (type !== undefined)
      expect(requested.has(chunkFile(manifest, component(type))), type).toBe(
        true,
      );
  }
  expectNoOtherComponents(manifest, requested, needed);
});

test("an address that is not a listed session downloads nothing beyond the list", async ({
  page,
}) => {
  const manifest = readManifest();
  const assets = recordAssets(page);
  await page.goto("/sessions/fixture-second");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: site.ui.errors.sessionNotFound.heading,
    }),
  ).toBeVisible();
  expect(assets.take()).toEqual(filesFor(manifest, SOURCES.entry));
});

test("a failed preload of the next slide's code does not stop that slide loading", async ({
  page,
}) => {
  // A slide followed by a slide of another type, whose code is preloaded.
  const target = orientation.slides.findIndex((slide, index) => {
    const next = typeAt(index + 2);
    return next !== undefined && next !== slide.type;
  });
  test.skip(target === -1, "all Orientation slides are of one type");
  const n = target + 1;
  const manifest = readManifest();
  const nextCode = chunkFile(manifest, component(typeAt(n + 1) ?? ""));
  let failures = 0;
  // Fail only the first request for the next slide's code: the speculative one.
  await page.route(`**/${nextCode}`, async (route) => {
    if (failures === 0) {
      failures += 1;
      await route.abort("internetdisconnected");
    } else {
      await route.fallback();
    }
  });
  await page.goto(orientation.path(orientation.at(n)));
  await expect(page.locator(".player__position")).toHaveText(position(n));
  await expect.poll(() => failures).toBe(1);

  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator(".player__position")).toHaveText(position(n + 1));
  await expect(page.locator(".player__slide .slide")).toBeVisible();
});

import { readdirSync, readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import catalog from "../../content/catalog.json" with { type: "json" };
import site from "../../content/site.json" with { type: "json" };
import { levelPath, sessionLevels } from "../../src/content/levels.ts";
import type { Level } from "../../src/content/schema.ts";
import { positionText } from "./level-content.ts";
import { expectNoBlockingAxe, viewports } from "./slide-preview.ts";

// Session levels in the player (#131), against the production build. GWEP
// staff edit the sessions, so the tests use the first available session
// with at least two levels, read from its content file, and work out each
// level's slides with the same rule the player uses.
const { ui } = site;

interface Slide {
  readonly id: string;
  readonly level?: Level;
}
interface Session {
  readonly slug: string;
  readonly slides: readonly Slide[];
}

const sessions = new Map(
  readdirSync("content/sessions").map((file) => {
    const session = JSON.parse(
      readFileSync(`content/sessions/${file}`, "utf8"),
    ) as Session;
    return [session.slug, session];
  }),
);
const session = catalog.sessions
  .filter((entry) => entry.available)
  .map((entry) => sessions.get(entry.slug))
  .find(
    (found) => found !== undefined && sessionLevels(found.slides).length > 1,
  );
const slides = session?.slides ?? [];
const levels = sessionLevels(slides);
const [low = 1, high = 1] = [levels[0], levels.at(-1)];

const name = (level: Level) => ui.levels.names[level];
const firstOf = (level: Level) =>
  slides.find((slide) => slide.level === level)?.id ?? "";
const address = (id: string, level: Level) =>
  `/sessions/${session?.slug ?? ""}/${id}?level=${String(level)}`;

async function expectSlide(page: Page, id: string, level: Level) {
  await expect(page).toHaveURL(address(id, level));
  await expect(page.locator(".player__position")).toHaveText(
    positionText(slides, id, level),
  );
}

const levelRow = (page: Page) =>
  page.getByRole("navigation", { name: ui.levels.buttons });

/** Moves on through the shared opening to a level's first slide. */
async function goToFirstOf(
  page: Page,
  level: Level,
  move: () => Promise<void>,
) {
  for (const { id } of levelPath(slides, level)) {
    await expectSlide(page, id, level);
    if (id === firstOf(level)) return;
    await move();
  }
}

test.beforeEach(() => {
  test.skip(session === undefined, "No session has two or more levels");
});

test("by keyboard alone: choose a level, skip both ways, then Back and Forward", async ({
  page,
}) => {
  await page.goto(`/sessions/${session?.slug ?? ""}`);
  await expect(
    page.getByRole("heading", { level: 2, name: ui.levels.choose }),
  ).toBeVisible();
  const choice = page.getByRole("button", { name: name(high) });
  for (let tries = 0; tries < 10; tries += 1) {
    if (await choice.evaluate((button) => button === document.activeElement))
      break;
    await page.keyboard.press("Tab");
  }
  await expect(choice).toBeFocused();
  await page.keyboard.press("Enter");

  // The shared opening first, then the chosen level's first slide.
  const start = levelPath(slides, high)[0]?.id ?? "";
  await expectSlide(page, start, high);
  await expect(page.locator(".player__slide")).toBeFocused();
  await goToFirstOf(page, high, () => page.keyboard.press("ArrowRight"));
  await expect(levelRow(page)).toBeVisible();
  await expect(levelRow(page).locator('[aria-current="true"]')).toHaveText(
    name(high),
  );

  // Skip down to the lowest level, by keyboard, with visible focus.
  const skip = levelRow(page).getByRole("button", { name: name(low) });
  await skip.focus();
  await expect(skip).toHaveCSS("outline-style", "solid");
  await page.keyboard.press("Enter");
  await expectSlide(page, firstOf(low), low);
  await expect(page.locator(".player__slide")).toBeFocused();

  // And back up again.
  await levelRow(page)
    .getByRole("button", { name: name(high) })
    .focus();
  await page.keyboard.press("Space");
  await expectSlide(page, firstOf(high), high);

  await page.goBack();
  await expectSlide(page, firstOf(low), low);
  await page.goForward();
  await expectSlide(page, firstOf(high), high);
});

test("a deep link to a level slide shows that level, and reload keeps a shared slide's level", async ({
  page,
}) => {
  await page.goto(address(firstOf(high), low));
  await expectSlide(page, firstOf(high), high);

  const shared = slides.find((slide) => slide.level === undefined)?.id ?? "";
  await page.goto(address(shared, high));
  await page.reload();
  await expectSlide(page, shared, high);
  await expect(levelRow(page)).toHaveCount(0);
});

for (const viewport of viewports) {
  test(`with a mouse on a ${viewport.name}: choose, skip, 44 px targets, 24 px text and axe`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto(`/sessions/${session?.slug ?? ""}`);
    const choices = page.locator(".level-choice__button");
    await expect(choices).toHaveCount(levels.length);
    await expectNoBlockingAxe(page);

    await page.getByRole("button", { name: name(low) }).click();
    await goToFirstOf(page, low, () =>
      page.getByRole("button", { name: ui.player.next }).click(),
    );
    const row = levelRow(page);
    for (const item of await row.locator("button, [aria-current]").all()) {
      const box = await item.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
      expect(
        Number.parseFloat(
          await item.evaluate((element) => getComputedStyle(element).fontSize),
        ),
      ).toBeGreaterThanOrEqual(24);
    }
    // Nothing pushes the page sideways.
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await expectNoBlockingAxe(page);

    await row.getByRole("button", { name: name(high) }).click();
    await expectSlide(page, firstOf(high), high);
  });
}

import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { measureSlideText } from "./slide-text.ts";

// Runs against the test-only preview page on the Vite dev server (see
// playwright.config.ts). Pictures come from tests/fixtures/media through
// request interception.
const PREVIEW = "http://localhost:4175/tests/visual/slides.html";

const viewports = [
  { name: "phone", width: 375, height: 667 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "shared screen", width: 1920, height: 1080 },
];

const picture = (alt: string) => ({
  src: "/media/test/landmark.png",
  alt,
  width: 1600,
  height: 1200,
});

const captions = ["The seaside", "The mountains", "A big city"];
const six = {
  type: "image-choice",
  id: "places",
  prompt: "Which of these places would you most like to visit?",
  choices: Array.from({ length: 6 }, (_, n) => ({
    image: picture(`Fixture place ${String(n + 1)}`),
    ...(n < captions.length ? { caption: captions[n] } : {}),
  })),
};

async function open(page: Page, slide: object) {
  await page.route("**/media/test/*.png", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: readFileSync(
        `tests/fixtures/media/${new URL(route.request().url()).pathname.split("/").pop() ?? ""}`,
      ),
    }),
  );
  await page.goto(
    `${PREVIEW}?slide=${encodeURIComponent(JSON.stringify(slide))}`,
  );
  await expect(page.locator(".slide")).toBeVisible();
  await expect(page.getByAltText("Fixture place 1")).toBeVisible();
}

const choices = (page: Page) => page.locator(".image-choice__button");

/** Where each picture button is on the page. */
const boxesOf = (page: Page) =>
  choices(page).evaluateAll((buttons) =>
    buttons.map((button) => {
      const { x, y, width, height } = button.getBoundingClientRect();
      return { x, y, width, height };
    }),
  );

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

for (const viewport of viewports) {
  test.describe(`image choice slide on a ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("six pictures are legible, large enough to press and fit the width, with no blocking axe issues", async ({
      page,
    }) => {
      await open(page, six);
      const facts = await measureSlideText(
        page,
        ".slide h2, .image-choice__caption",
      );
      expect(facts.horizontalScroll).toBe(false);
      expect(facts.texts).toHaveLength(1 + captions.length);
      for (const text of facts.texts) {
        expect(text.fontSize, text.text).toBeGreaterThanOrEqual(24);
        expect(text.contrast, text.text).toBeGreaterThanOrEqual(7);
        expect(text.insideWidth, text.text).toBe(true);
      }
      for (const box of await boxesOf(page)) {
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      await expectNoBlockingAxe(page);

      await choices(page).nth(2).click();
      await expect(choices(page).nth(2)).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expectNoBlockingAxe(page);
    });
  });
}

test("by keyboard: Tab moves through the pictures with a visible focus ring; Enter and Space choose and clear", async ({
  page,
}) => {
  await open(page, six);
  await page.keyboard.press("Tab");
  await expect(choices(page).nth(0)).toBeFocused();
  const ring = await choices(page)
    .nth(0)
    .evaluate((element) => {
      const style = getComputedStyle(element);
      return {
        style: style.outlineStyle,
        width: parseFloat(style.outlineWidth),
      };
    });
  expect(ring).toEqual({ style: "solid", width: 4 });

  await page.keyboard.press("Tab");
  await expect(choices(page).nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(choices(page).nth(1)).toHaveAttribute("aria-pressed", "true");
  await expect(choices(page).nth(1)).toBeFocused();

  await page.keyboard.press("Space");
  await expect(choices(page).nth(1)).toHaveAttribute("aria-pressed", "false");
});

test("a chosen picture is marked by a thicker border and a check mark, not colour alone", async ({
  page,
}) => {
  await open(page, six);
  const look = (index: number) =>
    choices(page)
      .nth(index)
      .evaluate((button) => ({
        border: parseFloat(getComputedStyle(button).borderTopWidth),
        mark:
          getComputedStyle(
            button.querySelector(".image-choice__mark") ?? button,
          ).display !== "none",
      }));
  const before = await look(0);
  expect(before.mark).toBe(false);

  await choices(page).nth(0).click();
  const after = await look(0);
  expect(after.mark).toBe(true);
  expect(after.border).toBeGreaterThan(before.border);
  expect(await look(1)).toEqual(before);
});

test("choosing does not move any picture", async ({ page }) => {
  await open(page, six);
  const before = await boxesOf(page);
  await choices(page).nth(4).click();
  expect(await boxesOf(page)).toEqual(before);
});

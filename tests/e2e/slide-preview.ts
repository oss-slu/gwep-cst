import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

// Shared by the slide type tests that run on the test-only preview page on
// the Vite dev server (see playwright.config.ts).
const PREVIEW = "http://localhost:4175/tests/visual/slides.html";

/** The three screen sizes every slide type is checked at. */
export const viewports = [
  { name: "phone", width: 375, height: 667 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "shared screen", width: 1920, height: 1080 },
] as const;

/**
 * Opens one slide on the preview page. Pictures under /media/test/ are
 * served from tests/fixtures/media.
 */
export async function openSlide(page: Page, slide: object) {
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
}

/**
 * No serious or critical axe findings on the page as it is now. Filtering
 * to those two levels is the project's rule (AGENTS.md, accessibility rule
 * 11), the same as every other axe check in these tests.
 */
export async function expectNoBlockingAxe(page: Page) {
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

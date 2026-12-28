import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import site from "../../content/site.json" with { type: "json" };
import { expectNoBlockingAxe, viewports } from "./slide-preview.ts";
import { expectLegibleText } from "./slide-text.ts";

// The meal builder and summary in the real session player, playing
// tests/visual/meal-session.json: Main course, Dessert and Drink builders,
// then the summary. A fixture, so GWEP can change Food Planning freely.
const PLAYER = "http://localhost:4175/tests/visual/player.html";
const { meal } = site.ui.slides;

async function open(page: Page, slide: string) {
  await page.route("**/media/test/*.png", (route) =>
    route.fulfill({
      contentType: "image/png",
      body: readFileSync("tests/fixtures/media/landmark.png"),
    }),
  );
  await page.goto(`${PLAYER}?session=meal&slide=${slide}`);
  await expect(page.locator(".slide")).toBeVisible();
}

const option = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const status = (page: Page) => page.locator(".meal-builder__status");
const heading = (page: Page) => page.locator(".slide h2");
/** Each course on the summary: its name and what it shows. */
const summary = (page: Page) =>
  page.locator(".meal-summary__course").evaluateAll((courses) =>
    courses.map((course) => ({
      course: course.querySelector("h3")?.textContent,
      shows: course.querySelector("p")?.textContent,
    })),
  );

/** Tab until the named option has focus, then press Enter: keyboard only. */
async function chooseByKeyboard(page: Page, name: string) {
  for (let tab = 0; tab < 12; tab += 1) {
    if (await option(page, name).evaluate((b) => b === document.activeElement))
      break;
    await page.keyboard.press("Tab");
  }
  await expect(option(page, name)).toBeFocused();
  await page.keyboard.press("Enter");
}

test("by keyboard alone: choose each course, change one, skip one, and see the whole meal", async ({
  page,
}) => {
  await open(page, "main");
  await chooseByKeyboard(page, "Fish pie");
  await expect(option(page, "Fish pie")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(status(page)).toHaveText("Fish pie chosen for Main course.");

  await page.keyboard.press("PageDown");
  await expect(heading(page)).toHaveText("Which dessert would you like?");
  await chooseByKeyboard(page, "Apple pie");

  // Drink is skipped: straight on to the summary.
  await page.keyboard.press("PageDown");
  await page.keyboard.press("PageDown");
  await expect(heading(page)).toHaveText("Your meal");
  expect(await summary(page)).toEqual([
    { course: "Main course", shows: "Fish pie" },
    { course: "Dessert", shows: "Apple pie" },
    { course: "Drink", shows: meal.skipped },
  ]);

  // Back to the main course: the choice is still there, and can change.
  for (let back = 0; back < 3; back += 1) await page.keyboard.press("PageUp");
  await expect(heading(page)).toHaveText("Which main course would you like?");
  await expect(option(page, "Fish pie")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await chooseByKeyboard(page, "Vegetable soup");
  await page.keyboard.press("PageDown");
  // Pressing the chosen dessert again clears it.
  await chooseByKeyboard(page, "Apple pie");
  await expect(status(page)).toHaveText("Choice cleared for Dessert.");

  await page.keyboard.press("PageDown");
  await page.keyboard.press("PageDown");
  expect(await summary(page)).toEqual([
    { course: "Main course", shows: "Vegetable soup" },
    { course: "Dessert", shows: meal.skipped },
    { course: "Drink", shows: meal.skipped },
  ]);
});

test("reloading the page forgets the meal", async ({ page }) => {
  await open(page, "main");
  await option(page, "Roast chicken").click();
  await page.reload();
  await expect(option(page, "Roast chicken")).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  await page.getByRole("button", { name: site.ui.player.next }).click();
  await page.getByRole("button", { name: site.ui.player.next }).click();
  await page.getByRole("button", { name: site.ui.player.next }).click();
  expect((await summary(page)).map((course) => course.shows)).toEqual([
    meal.skipped,
    meal.skipped,
    meal.skipped,
  ]);
});

for (const viewport of viewports) {
  test.describe(`meal slides on a ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("the builder and the summary are legible with large targets and no blocking axe issues", async ({
      page,
    }) => {
      await open(page, "main");
      await option(page, "Roast chicken").click();
      await expectLegibleText(
        page,
        ".slide h2, .meal-builder__course, .picture-button__caption, .meal-builder__status",
        6,
      );
      for (const button of await page.locator(".picture-button").all()) {
        const box = await button.boundingBox();
        expect(box?.width).toBeGreaterThanOrEqual(44);
        expect(box?.height).toBeGreaterThanOrEqual(44);
      }
      await expectNoBlockingAxe(page);

      for (let next = 0; next < 3; next += 1)
        await page.getByRole("button", { name: site.ui.player.next }).click();
      await expect(heading(page)).toHaveText("Your meal");
      await expect(page.locator(".meal-summary__picture")).toBeVisible();
      await expectLegibleText(
        page,
        ".slide h2, .meal-summary__name, .meal-summary__chosen, .meal-summary__skipped",
        7,
      );
      await expectNoBlockingAxe(page);
    });
  });
}

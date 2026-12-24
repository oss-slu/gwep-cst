import { expect, test, type Page } from "@playwright/test";
import site from "../../content/site.json" with { type: "json" };
import { expectNoBlockingAxe, openSlide, viewports } from "./slide-preview.ts";
import { expectLegibleText } from "./slide-text.ts";

const { ui } = site;

const quiz = {
  type: "quiz",
  id: "minutes",
  prompt: "How many minutes are there in one hour?",
  options: [
    { text: "30" },
    { text: "60", correct: true },
    { text: "90" },
    { text: "100" },
  ],
  explanation: "There are sixty minutes in an hour.",
};

const withPictures = {
  ...quiz,
  id: "pictures",
  options: quiz.options.slice(0, 3).map((option, n) => ({
    ...option,
    image: {
      src: "/media/test/landmark.png",
      alt: `Fixture clock ${String(n + 1)}`,
      width: 1600,
      height: 1200,
    },
  })),
};

const options = (page: Page) => page.locator(".quiz__option");
const revealButton = (page: Page) =>
  page.getByRole("button", { name: /^(Reveal|Hide) answer$/ });
const answer = (page: Page) => page.locator(".quiz__answer .slide__text");

/** Where the options and the button are on the page, not the screen. */
const layout = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll(".quiz__option, .show-hide")].map(
      (element) => {
        const { x, y, width, height } = element.getBoundingClientRect();
        return { x: x + window.scrollX, y: y + window.scrollY, width, height };
      },
    ),
  );

for (const viewport of viewports) {
  test.describe(`quiz slide on a ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("is legible with large targets, before and after the reveal, with no blocking axe issues", async ({
      page,
    }) => {
      await openSlide(page, quiz);
      await expectLegibleText(page, ".slide h2, .quiz__text", 5);
      for (const box of await layout(page)) {
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      await expectNoBlockingAxe(page);

      await options(page).nth(0).click();
      await revealButton(page).click();
      await expect(answer(page)).toBeVisible();
      await expectLegibleText(
        page,
        ".slide h2, .quiz__text, .quiz__answer .slide__text",
        6,
      );
      await expectNoBlockingAxe(page);
    });
  });
}

test("by keyboard alone: guess, reveal and hide, with visible focus that stays put", async ({
  page,
}) => {
  await openSlide(page, quiz);
  await page.keyboard.press("Tab");
  await expect(options(page).nth(0)).toBeFocused();
  const ring = await options(page)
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
  await page.keyboard.press("Space");
  await expect(options(page).nth(1)).toHaveAttribute("aria-pressed", "true");

  for (let tab = 0; tab < 3; tab += 1) await page.keyboard.press("Tab");
  await expect(revealButton(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(revealButton(page)).toHaveAttribute("aria-expanded", "true");
  await expect(revealButton(page)).toHaveAccessibleName(ui.slides.reveal.hide);
  await expect(revealButton(page)).toBeFocused();
  await expect(answer(page)).toHaveText(
    `The answer is 60. ${quiz.explanation}`,
  );
  await expect(
    options(page).nth(1).getByText(ui.slides.quiz.correct),
  ).toBeVisible();
  await expect(options(page).nth(0).locator(".quiz__correct")).toBeHidden();

  await page.keyboard.press("Space");
  await expect(answer(page)).toHaveCount(0);
  await expect(options(page).nth(1).locator(".quiz__correct")).toBeHidden();
});

test("guessing and revealing move nothing", async ({ page }) => {
  await openSlide(page, quiz);
  const before = await layout(page);
  await options(page).nth(2).click();
  await revealButton(page).click();
  await expect(answer(page)).toBeVisible();
  expect(await layout(page)).toEqual(before);
});

test.describe("options with pictures on a shared screen", () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test("are legible, sit three to a row, and have no blocking axe issues after the reveal", async ({
    page,
  }) => {
    await openSlide(page, withPictures);
    await expect(page.getByAltText("Fixture clock 1")).toBeVisible();
    const boxes = await layout(page);
    expect(
      new Set(boxes.slice(0, 3).map((box) => Math.round(box.y))).size,
    ).toBe(1);
    await revealButton(page).click();
    await expect(answer(page)).toBeVisible();
    await expectLegibleText(
      page,
      ".slide h2, .quiz__text, .quiz__answer .slide__text",
      5,
    );
    await expectNoBlockingAxe(page);
  });
});

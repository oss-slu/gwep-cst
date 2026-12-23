import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import site from "../../content/site.json" with { type: "json" };

// Runs against the test-only preview page on the Vite dev server (see
// playwright.config.ts). Pictures come from tests/fixtures/media through
// request interception.
const PREVIEW = "http://localhost:4175/tests/visual/slides.html";
const { ui } = site;

const viewports = [
  { name: "phone", width: 375, height: 667 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "shared screen", width: 1920, height: 1080 },
];

const withPicture = {
  type: "discussion",
  id: "school",
  prompt: "How did you get to school when you were a child?",
  image: {
    src: "/media/test/landmark.png",
    alt: "Fixture picture description",
    width: 1600,
    height: 1200,
  },
  followUps: [
    { text: "Did you walk, ride a bicycle or take a bus?" },
    { text: "Who went with you?" },
    { text: "What did you see on the way?" },
  ],
};

const questionOnly = {
  type: "discussion",
  id: "plain",
  prompt: "What is your favourite season, and why?",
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
}

const toggle = (page: Page) =>
  page.getByRole("button", { name: /^(Show|Hide) more questions$/ });

/** Size, contrast and position of every piece of text on the slide. */
function measure(page: Page) {
  return page.evaluate(() => {
    function luminance(rgb: number[]) {
      const [r = 0, g = 0, b = 0] = rgb.map((value) => {
        const c = value / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }
    function channels(color: string) {
      return (color.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    }
    function background(element: Element | null): string {
      for (let node = element; node; node = node.parentElement) {
        const color = getComputedStyle(node).backgroundColor;
        if (color !== "rgba(0, 0, 0, 0)" && color !== "transparent")
          return color;
      }
      return "rgb(255, 255, 255)";
    }
    const width = document.documentElement.clientWidth;
    return {
      horizontalScroll: document.documentElement.scrollWidth > width,
      texts: [...document.querySelectorAll(".slide h2, .slide li")].map(
        (element) => {
          const box = element.getBoundingClientRect();
          const style = getComputedStyle(element);
          const fore = luminance(channels(style.color));
          const back = luminance(channels(background(element)));
          return {
            text: element.textContent,
            fontSize: parseFloat(style.fontSize),
            contrast:
              (Math.max(fore, back) + 0.05) / (Math.min(fore, back) + 0.05),
            insideWidth: box.left >= 0 && box.right <= width,
          };
        },
      ),
    };
  });
}

async function expectReadable(page: Page, count: number) {
  const facts = await measure(page);
  expect(facts.horizontalScroll).toBe(false);
  expect(facts.texts).toHaveLength(count);
  for (const text of facts.texts) {
    expect(text.fontSize, text.text).toBeGreaterThanOrEqual(24);
    expect(text.contrast, text.text).toBeGreaterThanOrEqual(7);
    expect(text.insideWidth, text.text).toBe(true);
  }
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

for (const viewport of viewports) {
  test.describe(`discussion slide on a ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("is legible with the follow-ups hidden and shown, with no blocking axe issues", async ({
      page,
    }) => {
      await open(page, withPicture);
      await expect(
        page.getByAltText("Fixture picture description"),
      ).toBeVisible();
      await expectReadable(page, 1);
      await expectNoBlockingAxe(page);

      await toggle(page).click();
      await expect(page.getByRole("listitem")).toHaveCount(3);
      await expectReadable(page, 4);
      await expectNoBlockingAxe(page);
    });

    test("a question alone is legible and fits the screen", async ({
      page,
    }) => {
      await open(page, questionOnly);
      await expectReadable(page, 1);
      await expect(toggle(page)).toHaveCount(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollHeight <= window.innerHeight,
        ),
      ).toBe(true);
      await expectNoBlockingAxe(page);
    });
  });
}

test("by keyboard: Tab reaches the button with a visible focus ring; Enter and Space toggle the follow-ups", async ({
  page,
}) => {
  await open(page, withPicture);
  await page.keyboard.press("Tab");
  await expect(toggle(page)).toBeFocused();
  const ring = await toggle(page).evaluate((element) => {
    const style = getComputedStyle(element);
    return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
  });
  expect(ring.style).not.toBe("none");
  expect(ring.width).toBeGreaterThanOrEqual(2);

  await page.keyboard.press("Enter");
  await expect(page.getByText("Who went with you?")).toBeVisible();
  await expect(toggle(page)).toHaveAccessibleName(ui.slides.discussion.hide);
  await expect(toggle(page)).toHaveAttribute("aria-expanded", "true");
  await expect(toggle(page)).toBeFocused();

  await page.keyboard.press("Space");
  await expect(page.getByText("Who went with you?")).toHaveCount(0);
  await expect(toggle(page)).toHaveAccessibleName(ui.slides.discussion.show);
});

test("the button is at least 44 by 44 pixels and does not move when the follow-ups appear", async ({
  page,
}) => {
  await open(page, withPicture);
  await expect(page.getByAltText("Fixture picture description")).toBeVisible();
  const before = await toggle(page).boundingBox();
  expect(before?.width).toBeGreaterThanOrEqual(44);
  expect(before?.height).toBeGreaterThanOrEqual(44);
  await toggle(page).click();
  await expect(page.getByRole("listitem")).toHaveCount(3);
  expect(await toggle(page).boundingBox()).toEqual(before);
});

import { expect, type Page } from "@playwright/test";

/**
 * Layout facts measured in the page: for each element matching `selector`,
 * its font size, its contrast with the background behind it, and whether it
 * stays inside the viewport and the slide. Runs in the browser, so it is
 * self-contained.
 */
export function measureSlideText(page: Page, selector: string) {
  return page.evaluate((textSelector) => {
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

    const texts = [...document.querySelectorAll(textSelector)];
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    const slide = document.querySelector(".slide")?.getBoundingClientRect();
    return {
      horizontalScroll: document.documentElement.scrollWidth > width,
      fitsViewport: document.documentElement.scrollHeight <= window.innerHeight,
      texts: texts.map((element) => {
        const box = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const fore = luminance(channels(style.color));
        const back = luminance(channels(background(element)));
        return {
          text: element.textContent,
          fontSize: parseFloat(style.fontSize),
          contrast:
            (Math.max(fore, back) + 0.05) / (Math.min(fore, back) + 0.05),
          insideViewport:
            box.left >= 0 &&
            box.right <= width &&
            box.top >= 0 &&
            box.bottom <= height,
          insideWidth: box.left >= 0 && box.right <= width,
          insideSlide:
            slide !== undefined &&
            box.left >= slide.left &&
            box.right <= slide.right &&
            box.top >= slide.top &&
            box.bottom <= slide.bottom,
          clipped:
            element.scrollWidth > element.clientWidth ||
            element.scrollHeight > element.clientHeight,
        };
      }),
      marks: document.querySelectorAll(".slide svg, .slide canvas, .slide img")
        .length,
    };
  }, selector);
}

/**
 * Every element matching `selector` (and `count` of them, when given) is at
 * least 24px, at 7:1 contrast or better, and within the screen's width, with
 * no horizontal scrolling. Returns the facts for further checks.
 */
export async function expectLegibleText(
  page: Page,
  selector: string,
  count?: number,
) {
  const facts = await measureSlideText(page, selector);
  expect(facts.horizontalScroll).toBe(false);
  if (count !== undefined) expect(facts.texts).toHaveLength(count);
  for (const text of facts.texts) {
    expect(text.fontSize, text.text).toBeGreaterThanOrEqual(24);
    expect(text.contrast, text.text).toBeGreaterThanOrEqual(7);
    expect(text.insideWidth, text.text).toBe(true);
  }
  return facts;
}

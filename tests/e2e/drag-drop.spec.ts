import { expect, test, type Locator, type Page } from "@playwright/test";
import site from "../../content/site.json" with { type: "json" };
import { expectNoBlockingAxe, openSlide, viewports } from "./slide-preview.ts";
import { expectLegibleText } from "./slide-text.ts";

const text = site.ui.slides.dragDrop;

const sorting = {
  type: "drag-drop",
  id: "animals",
  prompt: "Which animals live on a farm, and which live in the wild?",
  groups: [
    { name: "Farm animals", items: [{ text: "Cow" }, { text: "Sheep" }] },
    { name: "Wild animals", items: [{ text: "Lion" }, { text: "Zebra" }] },
  ],
};

const LEGIBLE = ".slide h2, .drag-drop__name, .drag-drop__text, .button";
const area = (page: Page, name: string) =>
  page.getByRole("group", { name, exact: true });
const item = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });
const target = (page: Page, group: string) =>
  page.getByRole("button", { name: text.putIn.replace("{group}", group) });
const itemsIn = (page: Page, name: string) =>
  area(page, name).locator(".drag-drop__text");
const status = (page: Page) => page.getByRole("status");

async function center(locator: Locator) {
  const box = await locator.boundingBox();
  if (box === null) throw new Error("not on screen");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

for (const viewport of viewports) {
  test.describe(`drag and drop slide on a ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test("is legible with large targets, picked up, sorted and revealed, with no blocking axe issues", async ({
      page,
    }) => {
      await openSlide(page, sorting);
      // Heading, 3 area names, 4 items, 3 group buttons, 2 controls.
      await expectLegibleText(page, LEGIBLE, 13);
      for (const button of await page.locator(".slide button").all()) {
        const box = await button.boundingBox();
        expect(box?.width).toBeGreaterThanOrEqual(44);
        expect(box?.height).toBeGreaterThanOrEqual(44);
      }
      await expectNoBlockingAxe(page);

      await item(page, "Lion").click();
      await expect(item(page, "Lion")).toHaveAttribute("aria-pressed", "true");
      await expectLegibleText(page, `${LEGIBLE}, .drag-drop__status`, 14);
      await expectNoBlockingAxe(page);

      await target(page, "Wild animals").click();
      await expect(itemsIn(page, "Wild animals")).toHaveText(["Lion"]);
      await page.getByRole("button", { name: "Reveal answer" }).click();
      await expect(itemsIn(page, "Farm animals")).toHaveText(["Cow", "Sheep"]);
      await expectLegibleText(page, `${LEGIBLE}, .drag-drop__status`);
      await expectNoBlockingAxe(page);
    });
  });
}

test("by keyboard alone: pick up, place, cancel and start again, with visible focus", async ({
  page,
}) => {
  await openSlide(page, sorting);
  await page.keyboard.press("Tab");
  await expect(item(page, "Cow")).toBeFocused();
  const ring = await item(page, "Cow").evaluate((element) => {
    const style = getComputedStyle(element);
    return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
  });
  expect(ring).toEqual({ style: "solid", width: 4 });

  await page.keyboard.press("Enter");
  await expect(target(page, "Farm animals")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(itemsIn(page, "Farm animals")).toHaveText(["Cow"]);
  await expect(status(page)).toHaveText("Cow moved to Farm animals.");
  // Focus moves on to the next item still to sort.
  await expect(item(page, "Lion")).toBeFocused();

  await page.keyboard.press("Space");
  await expect(target(page, "Farm animals")).toBeFocused();
  // Past Cow, already in Farm animals, to the next group.
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(target(page, "Wild animals")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(itemsIn(page, "Wild animals")).toHaveText(["Lion"]);

  await expect(item(page, "Sheep")).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  await expect(status(page)).toHaveText(text.cancelled);
  await expect(item(page, "Sheep")).toBeFocused();
  await expect(item(page, "Sheep")).toHaveAttribute("aria-pressed", "false");

  for (const name of ["Sheep", "Zebra"]) {
    await expect(item(page, name)).toBeFocused();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
  }
  await expect(itemsIn(page, text.tray)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: text.startAgain }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(itemsIn(page, text.tray)).toHaveText([
    "Cow",
    "Lion",
    "Sheep",
    "Zebra",
  ]);
});

test("dragging with a mouse moves an item to the group it is dropped on", async ({
  page,
}) => {
  await openSlide(page, sorting);
  const from = await center(item(page, "Zebra"));
  const to = await center(area(page, "Wild animals"));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  // A quick drag: the first move is already outside the item.
  await page.mouse.move(to.x, to.y, { steps: 2 });
  await page.mouse.up();
  await expect(itemsIn(page, "Wild animals")).toHaveText(["Zebra"]);
  await expect(status(page)).toHaveText("Zebra moved to Wild animals.");
  // The drag did not also pick the item up.
  await expect(item(page, "Zebra")).toHaveAttribute("aria-pressed", "false");

  // Let go outside every group: nothing changes.
  const outside = await center(page.locator(".slide h2"));
  const lion = await center(item(page, "Lion"));
  await page.mouse.move(lion.x, lion.y);
  await page.mouse.down();
  await page.mouse.move(outside.x, outside.y, { steps: 10 });
  await page.mouse.up();
  await expect(itemsIn(page, text.tray)).toHaveText(["Cow", "Lion", "Sheep"]);
});

test.describe("on a touch screen", () => {
  test.use({
    viewport: { width: 768, height: 1024 },
    hasTouch: true,
    isMobile: true,
  });

  test("a finger can tap to pick an item up and place it, or drag it to a group", async ({
    page,
  }) => {
    await openSlide(page, sorting);
    // Taps first: Chromium does not count a touch that comes straight after
    // a drag as a new tap, though a person always pauses between the two.
    await item(page, "Lion").tap();
    await target(page, "Wild animals").tap();
    await expect(itemsIn(page, "Wild animals")).toHaveText(["Lion"]);

    const from = await center(item(page, "Cow"));
    const to = await center(area(page, "Farm animals"));
    const cdp = await page.context().newCDPSession(page);
    const touch = (
      type: "touchStart" | "touchMove" | "touchEnd",
      point?: { x: number; y: number },
    ) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: point === undefined ? [] : [point],
      });
    await touch("touchStart", from);
    for (let step = 1; step <= 10; step += 1) {
      await touch("touchMove", {
        x: from.x + ((to.x - from.x) * step) / 10,
        y: from.y + ((to.y - from.y) * step) / 10,
      });
    }
    await touch("touchEnd");
    await expect(itemsIn(page, "Farm animals")).toHaveText(["Cow"]);
  });
});

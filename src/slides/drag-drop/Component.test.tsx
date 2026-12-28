import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { format, ui } from "../../app/copy.ts";
import { slideRegistry } from "../registry.ts";
import { dragDropCmsFields } from "./cms.ts";
import { dragDropSlide } from "./index.ts";
import { DRAG_THRESHOLD } from "./pointer-drag.ts";
import {
  MAX_GROUPS,
  MAX_ITEMS,
  MAX_ITEMS_PER_GROUP,
  MIN_GROUPS,
  MIN_ITEMS_PER_GROUP,
  type DragDropSlideData,
} from "./schema.ts";
import { startingOrder } from "./starting-order.ts";

const DragDrop = (await dragDropSlide.loadComponent()).default;
const text = ui.slides.dragDrop;

const slide: DragDropSlideData = {
  type: "drag-drop",
  id: "animals",
  prompt: "Fixture: where does each animal live?",
  groups: [
    { name: "Farm", items: [{ text: "Cow" }, { text: "Sheep" }] },
    { name: "Wild", items: [{ text: "Lion" }] },
  ],
};

const area = (name: string) => screen.getByRole("group", { name });
const item = (name: string) => screen.getByRole("button", { name });
const target = (group: string) =>
  screen.getByRole("button", { name: format(text.putIn, { group }) });
const putBack = () => screen.getByRole("button", { name: text.putBack });
const revealButton = () =>
  screen.getByRole("button", { name: /^(Reveal|Hide) answer$/ });
const status = () => screen.getByRole("status");
const itemsIn = (name: string) =>
  [...area(name).querySelectorAll(".drag-drop__text")].map(
    (element) => element.textContent,
  );

describe("drag and drop slide", () => {
  it("starts with every item to sort, one from each group in turn, and nothing to place", () => {
    render(<DragDrop slide={slide} />);
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Fixture: where does each animal live?",
      }),
    ).toBeDefined();
    expect(itemsIn(text.tray)).toEqual(["Cow", "Lion", "Sheep"]);
    expect(itemsIn("Farm")).toEqual([]);
    expect(itemsIn("Wild")).toEqual([]);
    for (const button of [target("Farm"), target("Wild"), putBack()]) {
      expect(button.hasAttribute("disabled")).toBe(true);
    }
    expect(item("Cow").getAttribute("aria-pressed")).toBe("false");
    expect(status().textContent).toBe("");
  });

  it("picks an item up and puts it in a group by pressing, announcing each step", () => {
    render(<DragDrop slide={slide} />);
    fireEvent.click(item("Lion"));
    expect(item("Lion").getAttribute("aria-pressed")).toBe("true");
    expect(status().textContent).toBe(format(text.pickedUp, { item: "Lion" }));
    expect(target("Wild").hasAttribute("disabled")).toBe(false);
    // Already where it is: Still to sort cannot take it again.
    expect(putBack().hasAttribute("disabled")).toBe(true);

    fireEvent.click(target("Wild"));
    expect(itemsIn("Wild")).toEqual(["Lion"]);
    expect(itemsIn(text.tray)).toEqual(["Cow", "Sheep"]);
    expect(status().textContent).toBe(
      format(text.moved, { item: "Lion", group: "Wild" }),
    );
    expect(target("Wild").hasAttribute("disabled")).toBe(true);
  });

  it("moves focus to the first group on pick-up, then to the next item to sort", () => {
    render(<DragDrop slide={slide} />);
    fireEvent.click(item("Cow"));
    expect(document.activeElement).toBe(target("Farm"));
    fireEvent.click(target("Farm"));
    expect(document.activeElement).toBe(item("Lion"));
  });

  it("skips the item's own group when moving focus after pick-up", () => {
    render(<DragDrop slide={slide} />);
    fireEvent.click(item("Cow"));
    fireEvent.click(target("Farm"));
    fireEvent.click(item("Cow"));
    expect(document.activeElement).toBe(target("Wild"));
  });

  it("moves focus to Start again once every item is sorted", () => {
    render(<DragDrop slide={slide} />);
    for (const [name, group] of [
      ["Cow", "Farm"],
      ["Lion", "Wild"],
      ["Sheep", "Farm"],
    ] as const) {
      fireEvent.click(item(name));
      fireEvent.click(target(group));
    }
    expect(itemsIn(text.tray)).toEqual([]);
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: text.startAgain }),
    );
  });

  it("puts an item back, or moves it on to another group", () => {
    render(<DragDrop slide={slide} />);
    fireEvent.click(item("Cow"));
    fireEvent.click(target("Wild"));
    fireEvent.click(item("Cow"));
    fireEvent.click(target("Farm"));
    expect(itemsIn("Farm")).toEqual(["Cow"]);
    expect(itemsIn("Wild")).toEqual([]);

    fireEvent.click(item("Cow"));
    fireEvent.click(putBack());
    expect(itemsIn(text.tray)).toEqual(["Cow", "Lion", "Sheep"]);
    expect(status().textContent).toBe(format(text.returned, { item: "Cow" }));
  });

  it("cancels by pressing the item again or with Escape, focus back on the item", () => {
    render(<DragDrop slide={slide} />);
    fireEvent.click(item("Cow"));
    fireEvent.click(item("Cow"));
    expect(item("Cow").getAttribute("aria-pressed")).toBe("false");
    expect(status().textContent).toBe(text.cancelled);

    fireEvent.click(item("Sheep"));
    fireEvent.keyDown(target("Farm"), { key: "Escape" });
    expect(item("Sheep").getAttribute("aria-pressed")).toBe("false");
    expect(target("Farm").hasAttribute("disabled")).toBe(true);
    expect(document.activeElement).toBe(item("Sheep"));
  });

  it("ignores Escape when nothing is picked up", () => {
    render(<DragDrop slide={slide} />);
    fireEvent.keyDown(item("Cow"), { key: "Escape" });
    expect(status().textContent).toBe("");
  });

  it("picks up only one item at a time", () => {
    render(<DragDrop slide={slide} />);
    fireEvent.click(item("Cow"));
    fireEvent.click(item("Lion"));
    expect(item("Cow").getAttribute("aria-pressed")).toBe("false");
    expect(item("Lion").getAttribute("aria-pressed")).toBe("true");
  });

  it("reveals every item in its right group, and hides it to bring the group's sorting back", () => {
    render(<DragDrop slide={slide} />);
    fireEvent.click(item("Cow"));
    fireEvent.click(target("Wild"));
    fireEvent.click(item("Sheep"));
    fireEvent.click(revealButton());

    expect(revealButton().getAttribute("aria-expanded")).toBe("true");
    expect(itemsIn("Farm")).toEqual(["Cow", "Sheep"]);
    expect(itemsIn("Wild")).toEqual(["Lion"]);
    expect(status().textContent).toBe(text.revealed);
    // While revealed, nothing can be moved and nothing is marked wrong.
    expect(screen.queryByRole("button", { pressed: true })).toBeNull();
    expect(screen.queryByRole("button", { name: "Cow" })).toBeNull();
    expect(target("Farm").hasAttribute("disabled")).toBe(true);

    fireEvent.click(revealButton());
    expect(itemsIn("Wild")).toEqual(["Cow"]);
    expect(itemsIn(text.tray)).toEqual(["Lion", "Sheep"]);
    expect(status().textContent).toBe(text.hidden);
  });

  it("starts again: every item back to sort and the answer hidden", () => {
    render(<DragDrop slide={slide} />);
    fireEvent.click(item("Cow"));
    fireEvent.click(target("Farm"));
    fireEvent.click(revealButton());
    fireEvent.click(screen.getByRole("button", { name: text.startAgain }));
    expect(itemsIn(text.tray)).toEqual(["Cow", "Lion", "Sheep"]);
    expect(revealButton().getAttribute("aria-expanded")).toBe("false");
    expect(status().textContent).toBe(text.restarted);
  });

  it("starts fresh on another slide", () => {
    const { rerender } = render(<DragDrop slide={slide} />);
    fireEvent.click(item("Cow"));
    fireEvent.click(target("Farm"));
    rerender(<DragDrop slide={{ ...slide, id: "other" }} />);
    expect(itemsIn(text.tray)).toEqual(["Cow", "Lion", "Sheep"]);
    expect(status().textContent).toBe("");
  });

  it("leaves out an item picture that fails, keeping the item", () => {
    const picture = {
      src: "/media/test/landmark.png",
      alt: "Fixture lion",
      width: 1600,
      height: 1200,
    };
    render(
      <DragDrop
        slide={{
          ...slide,
          groups: [
            slide.groups[0] ?? { name: "", items: [] },
            { name: "Wild", items: [{ text: "Lion", image: picture }] },
          ],
        }}
      />,
    );
    fireEvent.error(screen.getByAltText("Fixture lion"));
    expect(screen.queryByAltText("Fixture lion")).toBeNull();
    expect(item("Lion")).toBeDefined();
  });

  it("renders supplied text as text, never as markup", () => {
    const { container } = render(
      <DragDrop
        slide={{
          ...slide,
          prompt: "<b>bold</b>",
          groups: [
            { name: "<i>x</i>", items: [{ text: "<script>x()</script>" }] },
            { name: "Wild", items: [{ text: "Lion" }] },
          ],
        }}
      />,
    );
    fireEvent.click(revealButton());
    expect(container.querySelector("b, i, script")).toBeNull();
    expect(screen.getByText("<b>bold</b>")).toBeDefined();
  });
});

describe("dragging an item", () => {
  // jsdom has no layout: each area gets a box 100px tall, one below the
  // other, in page order (Still to sort, Farm, Wild).
  let capture = vi.fn();
  beforeEach(() => {
    capture = vi.fn();
    HTMLElement.prototype.setPointerCapture = capture;
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      function (this: HTMLElement) {
        const areas = [...document.querySelectorAll(".drag-drop__area")];
        const index = areas.indexOf(this);
        const top = index * 100;
        return DOMRect.fromRect({ x: 0, y: top, width: 300, height: 100 });
      },
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const pointer = { pointerId: 1, isPrimary: true, button: 0 };
  function drag(element: HTMLElement, to: { x: number; y: number }) {
    fireEvent.pointerDown(element, { ...pointer, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(element, {
      ...pointer,
      clientX: to.x,
      clientY: to.y,
    });
    fireEvent.pointerUp(element, { ...pointer, clientX: to.x, clientY: to.y });
    // The browser's click after the drag must not pick the item up.
    fireEvent.click(element, { detail: 1 });
  }

  it("drops an item on the group it is let go over, and announces it", () => {
    render(<DragDrop slide={slide} />);
    drag(item("Lion"), { x: 50, y: 250 });
    expect(itemsIn("Wild")).toEqual(["Lion"]);
    expect(status().textContent).toBe(
      format(text.moved, { item: "Lion", group: "Wild" }),
    );
    expect(screen.queryByRole("button", { pressed: true })).toBeNull();
  });

  it("captures a mouse on press, so a quick drag that leaves the item still counts; leaves a finger to the browser", () => {
    render(<DragDrop slide={slide} />);
    const lion = item("Lion");
    fireEvent.pointerDown(lion, { ...pointer, pointerType: "touch" });
    expect(capture).not.toHaveBeenCalled();
    fireEvent.pointerDown(lion, {
      ...pointer,
      pointerType: "mouse",
      pointerId: 7,
    });
    expect(capture).toHaveBeenCalledWith(7);
  });

  it("leaves the item where it was when let go outside every group", () => {
    render(<DragDrop slide={slide} />);
    drag(item("Lion"), { x: 50, y: 900 });
    expect(itemsIn(text.tray)).toEqual(["Cow", "Lion", "Sheep"]);
    expect(status().textContent).toBe("");
  });

  it("treats a press that moves less than the threshold as a click", () => {
    render(<DragDrop slide={slide} />);
    const lion = item("Lion");
    fireEvent.pointerDown(lion, { ...pointer, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(lion, {
      ...pointer,
      clientX: 10 + DRAG_THRESHOLD - 1,
      clientY: 10,
    });
    fireEvent.pointerUp(lion, { ...pointer, clientX: 12, clientY: 10 });
    fireEvent.click(lion, { detail: 1 });
    expect(item("Lion").getAttribute("aria-pressed")).toBe("true");
  });

  it("follows the pointer while dragging, and stops on cancel", () => {
    render(<DragDrop slide={slide} />);
    const lion = item("Lion");
    fireEvent.pointerDown(lion, { ...pointer, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(lion, { ...pointer, clientX: 40, clientY: 30 });
    expect(lion.style.transform).toBe("translate(30px, 20px)");
    expect(lion.className).toContain("drag-drop__item--dragging");
    fireEvent.pointerCancel(lion, pointer);
    expect(lion.style.transform).toBe("");
    expect(itemsIn(text.tray)).toEqual(["Cow", "Lion", "Sheep"]);
  });

  it("ignores a second finger and other mouse buttons", () => {
    render(<DragDrop slide={slide} />);
    const lion = item("Lion");
    fireEvent.pointerDown(lion, { ...pointer, button: 2, clientX: 10 });
    fireEvent.pointerMove(lion, { ...pointer, clientX: 200, clientY: 250 });
    expect(lion.style.transform).toBe("");
    fireEvent.pointerDown(lion, { ...pointer, isPrimary: false, clientX: 10 });
    fireEvent.pointerMove(lion, { ...pointer, clientX: 200, clientY: 250 });
    expect(lion.style.transform).toBe("");
  });

  it("still lets the keyboard press an item after a drag", () => {
    render(<DragDrop slide={slide} />);
    drag(item("Lion"), { x: 50, y: 900 });
    // Enter or Space on a button sends a click with detail 0.
    fireEvent.click(item("Lion"), { detail: 0 });
    expect(item("Lion").getAttribute("aria-pressed")).toBe("true");
  });
});

describe("starting order", () => {
  it("takes one item from each group in turn", () => {
    const order = startingOrder([
      { name: "A", items: [{ text: "a1" }, { text: "a2" }, { text: "a3" }] },
      { name: "B", items: [{ text: "b1" }] },
      { name: "C", items: [{ text: "c1" }, { text: "c2" }] },
    ]);
    expect(
      order.map((entry) => `${entry.text}:${String(entry.group)}`),
    ).toEqual(["a1:0", "b1:1", "c1:2", "a2:0", "c2:2", "a3:0"]);
  });
});

describe("drag and drop editor fields", () => {
  it("allow as many groups and items as the schema does", () => {
    const groups = dragDropCmsFields.find((field) => field.name === "groups");
    expect(groups).toMatchObject({
      widget: "list",
      min: MIN_GROUPS,
      max: MAX_GROUPS,
    });
    const items =
      groups?.widget === "list"
        ? groups.fields.find((field) => field.name === "items")
        : undefined;
    expect(items).toMatchObject({
      widget: "list",
      min: MIN_ITEMS_PER_GROUP,
      max: MAX_ITEMS_PER_GROUP,
    });
    expect(
      items?.widget === "list" ? items.fields.map((field) => field.name) : [],
    ).toEqual(["text", "image"]);
  });
});

describe("drag and drop schema", () => {
  const check = (data: object) =>
    slideRegistry.slideSchema.safeParse({ ...slide, ...data });
  const messages = (data: object) =>
    check(data).error?.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`,
    );
  const group = (name: string, count: number) => ({
    name,
    items: Array.from({ length: count }, (_, n) => ({
      text: `${name} ${String(n)}`,
    })),
  });

  it("accepts two to four groups with up to twelve items in all", () => {
    expect(check({}).success).toBe(true);
    expect(
      check({
        groups: [group("A", 3), group("B", 3), group("C", 3), group("D", 3)],
      }).success,
    ).toBe(true);
  });

  it.each([
    [{ prompt: " " }, "prompt: Question must not be empty"],
    [
      { groups: [group("A", 2)] },
      `groups: A sorting slide needs at least ${String(MIN_GROUPS)} groups`,
    ],
    [
      { groups: ["A", "B", "C", "D", "E"].map((name) => group(name, 1)) },
      `groups: A sorting slide can have at most ${String(MAX_GROUPS)} groups`,
    ],
    [
      { groups: [group("A", 6), group("B", 6), group("C", 1)] },
      `groups: A sorting slide can have at most ${String(MAX_ITEMS)} items in all`,
    ],
    [
      { groups: [group("A", 7), group("B", 1)] },
      `groups.0.items: A group can have at most ${String(MAX_ITEMS_PER_GROUP)} items`,
    ],
    [
      { groups: [group("A", 0), group("B", 1)] },
      "groups.0.items: A group needs at least 1 item",
    ],
    [
      { groups: [group("A", 1), { ...group("B", 1), name: " " }] },
      "groups.1.name: Group name must not be empty",
    ],
    [
      { groups: [group("Farm", 1), { ...group("B", 1), name: "farm" }] },
      'groups: Two groups are both called "farm"; give each group its own name',
    ],
    [
      {
        groups: [
          { name: "A", items: [{ text: "Cow" }] },
          { name: "B", items: [{ text: "cow" }] },
        ],
      },
      'groups: Two items are both called "cow"; give each item its own words',
    ],
    [
      { groups: [{ name: "A", items: [{ text: " " }] }, group("B", 1)] },
      "groups.0.items.0.text: Item text must not be empty",
    ],
  ])("rejects %j", (change, message) => {
    expect(messages(change)).toEqual([message]);
  });

  it("rejects unknown fields", () => {
    expect(check({ score: 1 }).success).toBe(false);
    expect(
      check({
        groups: [
          { name: "A", items: [{ text: "a" }], colour: "red" },
          group("B", 1),
        ],
      }).success,
    ).toBe(false);
  });
});

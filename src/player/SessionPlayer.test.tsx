import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AudioPlayer } from "../media/audio-player.ts";
import { Route, Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import type { TestTextSlide } from "../../tests/support/test-slide-fields.ts";
import { testRegistry } from "../../tests/support/test-slides.ts";
import { SESSION_ROUTE } from "../app/paths.ts";
import { format, ui } from "../app/copy.ts";
import { ContentValidationError } from "../content/errors.ts";
import type { SlideComponent } from "../slides/types.ts";
import { createPlayerData, type PlayableSession } from "./player-data.ts";
import { SessionPlayer } from "./SessionPlayer.tsx";

type Slide = TestTextSlide;

const session: PlayableSession<Slide> = {
  slug: "orientation",
  title: "Fixture session",
  slides: ["one", "two", "three"].map((id) => ({
    type: "test-text" as const,
    id,
    text: `Fixture slide ${id}`,
  })),
};

async function setup(
  path: string,
  {
    loadSession = () => Promise.resolve(session),
    loadComponent = (slide: Slide) => testRegistry.loadComponent(slide),
  }: {
    loadSession?: (slug: string) => Promise<PlayableSession<Slide>>;
    loadComponent?: (slide: Slide) => Promise<SlideComponent<Slide>>;
  } = {},
) {
  const location = memoryLocation({ path, record: true });
  const data = createPlayerData({ loadSession }, { loadComponent });
  // Loading suspends, so rendering and every move happen inside an awaited act().
  await act(async () => {
    render(
      <Router hook={location.hook}>
        <Route path={SESSION_ROUTE}>
          {(params) => (
            <SessionPlayer
              data={data}
              slug={params.slug}
              slideId={params.slideId}
            />
          )}
        </Route>
      </Router>,
    );
    await Promise.resolve();
  });
  return location;
}

const slideArea = (position: string) =>
  screen.getByRole("region", { name: position });
const nextButton = () => screen.getByRole("button", { name: ui.player.next });
const previousButton = () =>
  screen.getByRole("button", { name: ui.player.previous });
const slides = () => document.querySelectorAll("[data-marker]");

async function press(key: string, options: Partial<KeyboardEventInit> = {}) {
  await act(async () => {
    fireEvent.keyDown(document.activeElement ?? document.body, {
      key,
      ...options,
    });
    await Promise.resolve();
  });
}

async function click(element: HTMLElement) {
  await act(async () => {
    fireEvent.click(element);
    await Promise.resolve();
  });
}

describe("session player", () => {
  it("opens the first slide and replaces the address, so Back skips the redirect", async () => {
    const location = await setup("/sessions/orientation");
    expect(await screen.findByText("Fixture slide one")).toBeDefined();
    expect(location.history).toEqual(["/sessions/orientation/one"]);
  });

  it("opens the slide named in the address and focuses the slide area", async () => {
    await setup("/sessions/orientation/two");
    expect(await screen.findByText("Fixture slide two")).toBeDefined();
    expect(document.activeElement).toBe(slideArea("Slide 2 of 3"));
    expect(
      screen.getByRole("heading", { level: 1, name: "Fixture session" }),
    ).toBeDefined();
  });

  it("moves with the buttons, one history entry per slide, keeping focus on the button", async () => {
    const location = await setup("/sessions/orientation/one");
    await screen.findByText("Fixture slide one");
    expect(previousButton()).toHaveProperty("disabled", true);

    nextButton().focus();
    await click(nextButton());

    expect(await screen.findByText("Fixture slide two")).toBeDefined();
    expect(document.activeElement).toBe(nextButton());
    expect(location.history).toEqual([
      "/sessions/orientation/one",
      "/sessions/orientation/two",
    ]);
  });

  it("mounts only the current slide and unmounts the previous one", async () => {
    await setup("/sessions/orientation/one");
    const first = await screen.findByText("Fixture slide one");

    await click(nextButton());
    const second = await screen.findByText("Fixture slide two");

    // Both slides use the same component, so without a fresh mount React
    // would reuse the first element. It must be a new element instead.
    expect(first.isConnected).toBe(false);
    expect(second).not.toBe(first);
    expect(slides()).toHaveLength(1);
  });

  it("moves focus to the slide when the pressed button becomes disabled", async () => {
    await setup("/sessions/orientation/two");
    await screen.findByText("Fixture slide two");

    nextButton().focus();
    await click(nextButton());

    await screen.findByText("Fixture slide three");
    expect(nextButton()).toHaveProperty("disabled", true);
    expect(document.activeElement).toBe(slideArea("Slide 3 of 3"));
  });

  it("moves with the arrow and page keys, leaving focus in place", async () => {
    await setup("/sessions/orientation/one");
    await screen.findByText("Fixture slide one");
    const back = screen.getByRole("link", { name: ui.backToSessions });
    back.focus();

    await press("ArrowRight");
    expect(await screen.findByText("Fixture slide two")).toBeDefined();
    expect(document.activeElement).toBe(back);

    await press("PageDown");
    expect(await screen.findByText("Fixture slide three")).toBeDefined();
    await press("PageUp");
    expect(await screen.findByText("Fixture slide two")).toBeDefined();
    await press("ArrowLeft");
    expect(await screen.findByText("Fixture slide one")).toBeDefined();
    expect(document.activeElement).toBe(back);
  });

  it("moves focus to the slide when a key disables the focused button", async () => {
    await setup("/sessions/orientation/two");
    await screen.findByText("Fixture slide two");
    previousButton().focus();

    await press("ArrowLeft");

    await screen.findByText("Fixture slide one");
    expect(document.activeElement).toBe(slideArea("Slide 1 of 3"));
  });

  it("does nothing past the first or last slide", async () => {
    const location = await setup("/sessions/orientation/one");
    await screen.findByText("Fixture slide one");
    await press("ArrowLeft");
    await press("PageUp");
    expect(location.history).toEqual(["/sessions/orientation/one"]);
  });

  it.each([
    ["with a modifier key", { ctrlKey: true }],
    ["with Shift", { shiftKey: true }],
    ["held down", { repeat: true }],
  ])("ignores keys pressed %s", async (_name, options) => {
    const location = await setup("/sessions/orientation/one");
    await screen.findByText("Fixture slide one");
    await press("ArrowRight", options);
    expect(location.history).toEqual(["/sessions/orientation/one"]);
  });

  it("ignores keys typed into a text field", async () => {
    const location = await setup("/sessions/orientation/one");
    await screen.findByText("Fixture slide one");
    const field = document.createElement("input");
    document.body.append(field);
    try {
      field.focus();
      await press("ArrowRight");
      expect(location.history).toEqual(["/sessions/orientation/one"]);
    } finally {
      field.remove();
    }
  });

  it("explains an unknown slide id and links to the first slide", async () => {
    await setup("/sessions/orientation/nope");
    const heading = await screen.findByRole("heading", {
      name: ui.errors.slideNotFound.heading,
    });
    expect(document.activeElement).toBe(heading);
    expect(
      screen
        .getByRole("link", { name: ui.errors.slideNotFound.firstSlide })
        .getAttribute("href"),
    ).toBe("/sessions/orientation/one");
    expect(
      screen
        .getByRole("link", { name: ui.backToSessions })
        .getAttribute("href"),
    ).toBe("/");
  });

  it("explains invalid content without offering a retry", async () => {
    await setup("/sessions/orientation/one", {
      loadSession: () =>
        Promise.reject(
          new ContentValidationError([
            { file: "orientation.json", path: "number", message: "Bad" },
          ]),
        ),
    });
    const heading = await screen.findByRole("heading", {
      name: ui.errors.invalidContent.heading,
    });
    expect(document.activeElement).toBe(heading);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("recovers from a failed session download with Try again", async () => {
    const loadSession = vi
      .fn<() => Promise<PlayableSession<Slide>>>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValue(session);
    await setup("/sessions/orientation/one", { loadSession });

    const heading = await screen.findByRole("heading", {
      name: ui.errors.loadFailed.heading,
    });
    expect(document.activeElement).toBe(heading);
    await click(
      screen.getByRole("button", { name: ui.errors.loadFailed.retry }),
    );

    expect(await screen.findByText("Fixture slide one")).toBeDefined();
    expect(loadSession).toHaveBeenCalledTimes(2);
  });

  it("offers Reload page when trying again fails too", async () => {
    await setup("/sessions/orientation/one", {
      loadSession: () => Promise.reject(new TypeError("Failed to fetch")),
    });
    await click(
      await screen.findByRole("button", { name: ui.errors.loadFailed.retry }),
    );
    expect(
      await screen.findByRole("button", { name: ui.errors.loadFailed.reload }),
    ).toBeDefined();
  });

  it("keeps the controls when a slide component fails, and recovers", async () => {
    const loadComponent = vi
      .fn<(slide: Slide) => Promise<SlideComponent<Slide>>>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockImplementation((slide) => testRegistry.loadComponent(slide));
    await setup("/sessions/orientation/one", { loadComponent });

    const heading = await screen.findByRole("heading", {
      level: 2,
      name: ui.errors.loadFailed.heading,
    });
    expect(slideArea("Slide 1 of 3").contains(heading)).toBe(true);
    expect(document.activeElement).toBe(heading);
    expect(nextButton()).toBeDefined();

    screen.getByRole("button", { name: ui.errors.loadFailed.retry }).focus();
    await click(
      screen.getByRole("button", { name: ui.errors.loadFailed.retry }),
    );
    expect(await screen.findByText("Fixture slide one")).toBeDefined();
    expect(document.activeElement).toBe(slideArea("Slide 1 of 3"));
  });

  it("does not carry a pending retry's focus over to another slide", async () => {
    // Slides one and two share a type, so both wait on the same retried
    // download, which stays pending until the facilitator has moved on.
    let finishRetry: (component: SlideComponent<Slide>) => void = () => {};
    const [first] = session.slides;
    if (first === undefined) throw new Error("The fixture has slides");
    const component = await testRegistry.loadComponent(first);
    const loadComponent = vi
      .fn<(slide: Slide) => Promise<SlideComponent<Slide>>>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishRetry = resolve;
        }),
      );
    await setup("/sessions/orientation/one", { loadComponent });
    await click(
      await screen.findByRole("button", { name: ui.errors.loadFailed.retry }),
    );

    nextButton().focus();
    await click(nextButton());
    await act(async () => {
      finishRetry(component);
      await Promise.resolve();
    });

    expect(await screen.findByText("Fixture slide two")).toBeDefined();
    expect(document.activeElement).toBe(nextButton());
  });

  it("stops any sound when moving to another slide", async () => {
    const stop = vi.spyOn(AudioPlayer.prototype, "stop");
    await setup("/sessions/orientation/one");
    await screen.findByText("Fixture slide one");
    stop.mockClear();
    await click(nextButton());
    await screen.findByText("Fixture slide two");
    expect(stop).toHaveBeenCalled();
    stop.mockRestore();
  });

  it("preloads only the immediate next slide", async () => {
    const preloaded: string[] = [];
    const NativeImage = window.Image;
    const spy = vi.spyOn(window, "Image").mockImplementation(function () {
      const element = new NativeImage();
      queueMicrotask(() => preloaded.push(element.getAttribute("src") ?? ""));
      return element;
    });
    const media = (id: string) => ({
      type: "test-media" as const,
      id,
      image: { src: `/media/o/${id}.png`, alt: id, width: 4, height: 3 },
      sound: { src: `/media/o/${id}.mp3`, description: id },
    });
    const withPictures = {
      ...session,
      slides: [session.slides[0], media("two"), media("three")],
    } as unknown as PlayableSession<Slide>;
    await setup("/sessions/orientation/one", {
      loadSession: () => Promise.resolve(withPictures),
    });
    await screen.findByText("Fixture slide one");
    await act(async () => {
      await Promise.resolve();
    });
    expect(preloaded).toEqual(["/media/o/two.png"]);
    spy.mockRestore();
  });

  it("shows a preloaded slide at once, without a loading state", async () => {
    const media = {
      type: "test-media" as const,
      id: "two",
      image: {
        src: "/media/o/two.png",
        alt: "Fixture picture two",
        width: 4,
        height: 3,
      },
      sound: { src: "/media/o/two.mp3", description: "two" },
    };
    const mixed = {
      ...session,
      slides: [session.slides[0], media],
    } as unknown as PlayableSession<Slide>;
    const loads: Promise<SlideComponent<Slide>>[] = [];
    await setup("/sessions/orientation/one", {
      loadSession: () => Promise.resolve(mixed),
      loadComponent: (slide) => {
        const load = testRegistry.loadComponent(slide);
        if (slide.id === "two") loads.push(load);
        return load;
      },
    });
    await screen.findByText("Fixture slide one");
    // Wait for the preload of slide two's (different) component itself,
    // not a timer tick, which a busy machine can outrun.
    expect(loads).toHaveLength(1);
    await act(async () => {
      await Promise.all(loads);
    });
    fireEvent.click(nextButton());
    // Rendered in the same update: no "Loading…" in between.
    expect(screen.getByAltText("Fixture picture two")).toBeDefined();
    expect(screen.queryByText(ui.loading)).toBeNull();
  });
});

describe("session levels in the player (#131)", () => {
  // Shared opening, two Level 1 slides, one each at Levels 2 and 3, and a
  // shared closing.
  const levelled: PlayableSession<Slide> = {
    slug: "orientation",
    title: "Fixture session",
    slides: (
      [
        ["welcome", undefined],
        ["basic-1", 1],
        ["basic-2", 1],
        ["middle", 2],
        ["hard", 3],
        ["closing", undefined],
      ] as const
    ).map(([id, level]) => ({
      type: "test-text" as const,
      id,
      text: `Fixture slide ${id}`,
      ...(level === undefined ? {} : { level }),
    })),
  };
  const open = (path: string) =>
    setup(path, { loadSession: () => Promise.resolve(levelled) });
  const names = ui.levels.names;
  const at = (level: 1 | 2 | 3, current: number, total: number) =>
    format(ui.levels.position, { level: names[level], current, total });
  const levelRow = () =>
    screen.queryByRole("navigation", { name: ui.levels.buttons });

  it("asks which level to start with, then opens the shared opening at that level", async () => {
    const location = await open("/sessions/orientation");
    expect(
      await screen.findByRole("heading", { level: 2, name: ui.levels.choose }),
    ).toBeDefined();
    expect(
      screen.getAllByRole("button").map((button) => button.textContent),
    ).toEqual([names[1], names[2], names[3]]);

    await click(screen.getByRole("button", { name: names[2] }));

    expect(await screen.findByText("Fixture slide welcome")).toBeDefined();
    expect(location.history).toEqual([
      "/sessions/orientation",
      "/sessions/orientation/welcome?level=2",
    ]);
    expect(document.activeElement).toBe(slideArea(at(2, 1, 3)));
    // The shared opening shows no row of levels.
    expect(levelRow()).toBeNull();
  });

  it("goes through the shared slides and the chosen level only, then to the closing", async () => {
    const location = await open("/sessions/orientation/welcome?level=2");
    await screen.findByText("Fixture slide welcome");
    await click(nextButton());
    expect(await screen.findByText("Fixture slide middle")).toBeDefined();
    expect(screen.getByText(at(2, 2, 3))).toBeDefined();
    await press("ArrowRight");
    expect(await screen.findByText("Fixture slide closing")).toBeDefined();
    expect(nextButton()).toHaveProperty("disabled", true);
    await press("ArrowLeft");
    await press("ArrowLeft");
    expect(await screen.findByText("Fixture slide welcome")).toBeDefined();
    expect(location.history).toEqual([
      "/sessions/orientation/welcome?level=2",
      "/sessions/orientation/middle?level=2",
      "/sessions/orientation/closing?level=2",
      "/sessions/orientation/middle?level=2",
      "/sessions/orientation/welcome?level=2",
    ]);
  });

  it("shows the levels on a level slide, the current one in words and marked current", async () => {
    await open("/sessions/orientation/basic-2?level=1");
    await screen.findByText("Fixture slide basic-2");
    const row = levelRow();
    if (row === null) throw new Error("no row of levels");
    const current = row.querySelector('[aria-current="true"]');
    expect(current?.textContent).toBe(names[1]);
    expect(current?.tagName).toBe("SPAN");
    expect(
      within(row)
        .getAllByRole("button")
        .map((button) => button.textContent),
    ).toEqual([names[2], names[3]]);
    expect(screen.getByText(at(1, 3, 4))).toBeDefined();
  });

  it("skips to another level's first slide, both ways, moving focus to the slide", async () => {
    const location = await open("/sessions/orientation/basic-1?level=1");
    await screen.findByText("Fixture slide basic-1");
    await click(screen.getByRole("button", { name: names[3] }));
    expect(await screen.findByText("Fixture slide hard")).toBeDefined();
    expect(document.activeElement).toBe(slideArea(at(3, 2, 3)));
    // The position line, which names the level, is the announced text.
    expect(screen.getByText(at(3, 2, 3)).getAttribute("aria-live")).toBe(
      "polite",
    );

    await click(screen.getByRole("button", { name: names[1] }));
    expect(await screen.findByText("Fixture slide basic-1")).toBeDefined();
    expect(location.history).toEqual([
      "/sessions/orientation/basic-1?level=1",
      "/sessions/orientation/hard?level=3",
      "/sessions/orientation/basic-1?level=1",
    ]);
  });

  it("shows no row of levels in a session with only one level", async () => {
    const single = {
      ...levelled,
      slides: levelled.slides.filter(
        (slide) => slide.level !== 2 && slide.level !== 3,
      ),
    };
    await setup("/sessions/orientation/basic-1?level=1", {
      loadSession: () => Promise.resolve(single),
    });
    await screen.findByText("Fixture slide basic-1");
    expect(levelRow()).toBeNull();
    expect(screen.getByText(at(1, 2, 4))).toBeDefined();
  });

  it("opens a session with only one level on its first slide, with no choice to make", async () => {
    const single = {
      ...levelled,
      slides: levelled.slides.filter(
        (slide) => slide.level !== 1 && slide.level !== 3,
      ),
    };
    const location = await setup("/sessions/orientation", {
      loadSession: () => Promise.resolve(single),
    });
    expect(await screen.findByText("Fixture slide welcome")).toBeDefined();
    expect(
      screen.queryByRole("heading", { name: ui.levels.choose }),
    ).toBeNull();
    expect(location.history).toEqual(["/sessions/orientation/welcome?level=2"]);
    expect(screen.getByText(at(2, 1, 3))).toBeDefined();
  });

  it("shows a deep-linked level slide at its own level, whatever the address says", async () => {
    const location = await open("/sessions/orientation/hard?level=1");
    await screen.findByText("Fixture slide hard");
    expect(screen.getByText(at(3, 2, 3))).toBeDefined();
    // The address is corrected in place, not added to the history.
    expect(location.history).toEqual(["/sessions/orientation/hard?level=3"]);
    await click(nextButton());
    expect(await screen.findByText("Fixture slide closing")).toBeDefined();
    expect(screen.getByText(at(3, 3, 3))).toBeDefined();
  });

  it.each(["", "?level=7"])(
    "shows a shared slide at Level 1 when the address names no level it has (%j)",
    async (search) => {
      const location = await open(`/sessions/orientation/closing${search}`);
      await screen.findByText("Fixture slide closing");
      expect(screen.getByText(at(1, 4, 4))).toBeDefined();
      expect(location.history).toEqual([
        "/sessions/orientation/closing?level=1",
      ]);
      await click(previousButton());
      expect(await screen.findByText("Fixture slide basic-2")).toBeDefined();
    },
  );
});

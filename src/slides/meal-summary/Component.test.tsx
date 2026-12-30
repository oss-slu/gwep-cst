import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Route, Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { SESSION_ROUTE } from "../../app/paths.ts";
import { ui } from "../../app/copy.ts";
import { sessionSchema } from "../../content/session-schema.ts";
import { createPlayerData } from "../../player/player-data.ts";
import { SessionPlayer } from "../../player/SessionPlayer.tsx";
import { mealBuilderSlide } from "../meal-builder/index.ts";
import type { MealBuilderSlideData } from "../meal-builder/schema.ts";
import { slideRegistry } from "../registry.ts";
import { SessionChoicesProvider } from "../session-choices.tsx";
import { mealSummaryCmsFields } from "./cms.ts";
import { mealSummarySlide } from "./index.ts";
import {
  NO_BUILDER_MESSAGE,
  summariesWithoutBuilders,
  type MealSummarySlideData,
} from "./schema.ts";

const MealSummary = (await mealSummarySlide.loadComponent()).default;
const MealBuilder = (await mealBuilderSlide.loadComponent()).default;

function builder(id: string, names: readonly string[]): MealBuilderSlideData {
  return {
    type: "meal-builder",
    id,
    course: `Fixture ${id}`,
    prompt: `Fixture: which ${id}?`,
    options: names.map((text) => ({
      text,
      image: {
        src: `/media/test/${text}.png`,
        alt: `Picture of ${text}`,
        width: 1600,
        height: 1200,
      },
    })),
  };
}

const main = builder("main", ["Chicken", "Fish"]);
const dessert = builder("dessert", ["Cake", "Fruit"]);
const summary: MealSummarySlideData = {
  type: "meal-summary",
  id: "meal",
  heading: "Fixture: your meal",
};

const course = (name: string) =>
  screen.getByRole("heading", { level: 3, name }).closest("li");

describe("meal summary slide", () => {
  it("shows every course before it with its choice, and says plainly when nothing was chosen", () => {
    const after = builder("drink", ["Tea", "Coffee"]);
    render(
      <SessionChoicesProvider slides={[main, dessert, summary, after]}>
        <MealBuilder slide={main} />
        <MealSummary slide={summary} />
      </SessionChoicesProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Picture of Fish Fish" }),
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Fixture: your meal" }),
    ).toBeDefined();
    const mainCard = within(course("Fixture main") ?? document.body);
    expect(mainCard.getByText("Fish")).toBeDefined();
    expect(mainCard.getByAltText("Picture of Fish")).toBeDefined();
    const dessertCard = within(course("Fixture dessert") ?? document.body);
    expect(dessertCard.getByText(ui.slides.meal.skipped)).toBeDefined();
    // Only the courses before the summary.
    expect(screen.queryByRole("heading", { name: "Fixture drink" })).toBeNull();
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(2);
  });

  it("keeps the chosen name when the picture fails", () => {
    render(
      <SessionChoicesProvider slides={[main, summary]}>
        <MealBuilder slide={main} />
        <MealSummary slide={summary} />
      </SessionChoicesProvider>,
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Picture of Chicken Chicken" }),
    );
    const card = within(course("Fixture main") ?? document.body);
    fireEvent.error(card.getByAltText("Picture of Chicken"));
    expect(card.queryByAltText("Picture of Chicken")).toBeNull();
    expect(card.getByText("Chicken")).toBeDefined();
  });
});

describe("meal choices in the session player", () => {
  const session = {
    slug: "food",
    title: "Fixture food",
    slides: [main, dessert, summary],
  };

  async function setup(path = "/sessions/food/main", playing = session) {
    const location = memoryLocation({ path });
    const data = createPlayerData(
      { loadSession: () => Promise.resolve(playing) },
      slideRegistry,
    );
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
  async function go(location: { navigate: (to: string) => void }, to: string) {
    await act(async () => {
      location.navigate(to);
      await Promise.resolve();
    });
  }

  it("keeps the choices through moving between slides, and forgets them when the session is left", async () => {
    const location = await setup();
    fireEvent.click(
      await screen.findByRole("button", { name: "Picture of Fish Fish" }),
    );
    await go(location, "/sessions/food/dessert");
    await go(location, "/sessions/food/main");
    expect(
      (
        await screen.findByRole("button", { name: "Picture of Fish Fish" })
      ).getAttribute("aria-pressed"),
    ).toBe("true");

    await go(location, "/sessions/food/meal");
    const card = within(
      (
        await screen.findByRole("heading", { level: 3, name: "Fixture main" })
      ).closest("li") ?? document.body,
    );
    expect(card.getByText("Fish")).toBeDefined();

    await go(location, "/");
    await go(location, "/sessions/food/meal");
    const again = within(
      (
        await screen.findByRole("heading", { level: 3, name: "Fixture main" })
      ).closest("li") ?? document.body,
    );
    expect(again.getByText(ui.slides.meal.skipped)).toBeDefined();
  });

  it("shows only the courses on the level's path, keeping choices through a change of level (#131)", async () => {
    const drink = builder("drink", ["Tea", "Coffee"]);
    const levelled = {
      ...session,
      slides: [
        main,
        { ...dessert, level: 1 as const },
        { ...drink, level: 2 as const },
        summary,
      ],
    };
    const location = await setup("/sessions/food/main?level=1", levelled);
    fireEvent.click(
      await screen.findByRole("button", { name: "Picture of Fish Fish" }),
    );
    const courses = async () =>
      (await screen.findAllByRole("heading", { level: 3 })).map(
        (heading) => heading.textContent,
      );

    await go(location, "/sessions/food/meal?level=1");
    expect(await courses()).toEqual(["Fixture main", "Fixture dessert"]);

    await go(location, "/sessions/food/meal?level=2");
    expect(await courses()).toEqual(["Fixture main", "Fixture drink"]);
    const card = within(course("Fixture main") ?? document.body);
    expect(card.getByText("Fish")).toBeDefined();
  });
});

describe("the meal summary rule", () => {
  const parse = (slides: readonly object[]) =>
    sessionSchema.safeParse({ slug: "food", number: 3, title: "Food", slides });

  it("accepts a summary after at least one meal builder", () => {
    expect(parse([main, summary]).success).toBe(true);
  });

  it("rejects a summary with no meal builder before it, pointing at the summary", () => {
    const result = parse([summary, main]);
    expect(
      result.error?.issues.map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`,
      ),
    ).toEqual([`slides.0.type: ${NO_BUILDER_MESSAGE}`]);
  });

  it("needs a builder before the summary on every level's path (#131)", () => {
    const at = <T extends object>(slide: T, level: 1 | 2) => ({
      ...slide,
      level,
    });
    expect(parse([main, at(dessert, 1), summary]).success).toBe(true);
    // Each level has its own builder before the shared summary.
    expect(parse([at(main, 1), at(dessert, 2), summary]).success).toBe(true);
    // Level 2 sees only a title slide before the shared summary.
    const pause = { type: "title", id: "pause", heading: "Fixture pause" };
    const lonely = parse([at(main, 1), at(pause, 2), summary]);
    expect(
      lonely.error?.issues.map(
        (issue) => `${issue.path.join(".")}: ${issue.message}`,
      ),
    ).toEqual([`slides.2.type: ${NO_BUILDER_MESSAGE}`]);
    const ownLevel = parse([at(main, 1), at(summary, 2)]);
    expect(ownLevel.error?.issues.map((issue) => issue.path.join("."))).toEqual(
      ["slides.1.type"],
    );
  });

  it("finds every lonely summary", () => {
    expect(
      summariesWithoutBuilders([
        { type: "meal-summary" },
        { type: "title" },
        { type: "meal-summary" },
        { type: "meal-builder" },
        { type: "meal-summary" },
      ]),
    ).toEqual([0, 2]);
  });
});

describe("meal summary editor fields", () => {
  it("ask only for the heading", () => {
    expect(mealSummaryCmsFields.map((field) => field.name)).toEqual([
      "heading",
    ]);
  });
});

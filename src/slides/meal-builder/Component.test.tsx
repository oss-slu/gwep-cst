import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { format, ui } from "../../app/copy.ts";
import { slideRegistry } from "../registry.ts";
import { SessionChoicesProvider } from "../session-choices.tsx";
import { mealBuilderCmsFields } from "./cms.ts";
import { mealBuilderSlide } from "./index.ts";
import {
  MAX_OPTIONS,
  MIN_OPTIONS,
  isMealBuilder,
  type MealBuilderSlideData,
} from "./schema.ts";

const MealBuilder = (await mealBuilderSlide.loadComponent()).default;

const picture = (name: string) => ({
  src: `/media/test/${name}.png`,
  alt: "",
  decorative: true,
  width: 1600,
  height: 1200,
});

const mainCourse: MealBuilderSlideData = {
  type: "meal-builder",
  id: "main",
  course: "Main course",
  prompt: "Fixture: which main course would you like?",
  options: [
    { text: "Roast chicken", image: picture("chicken") },
    { text: "Fish pie", image: picture("fish") },
  ],
};

function renderBuilder(slide: MealBuilderSlideData = mainCourse) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <SessionChoicesProvider slides={[slide]}>{children}</SessionChoicesProvider>
  );
  return render(<MealBuilder slide={slide} />, { wrapper });
}

const option = (name: string) => screen.getByRole("button", { name });
const status = () => screen.getByRole("status");

describe("meal builder slide", () => {
  it("shows the course, the question and the choices, none chosen", () => {
    renderBuilder();
    expect(screen.getByText("Main course")).toBeDefined();
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Fixture: which main course would you like?",
      }),
    ).toBeDefined();
    for (const name of ["Roast chicken", "Fish pie"]) {
      expect(option(name).getAttribute("aria-pressed")).toBe("false");
    }
    expect(status().textContent).toBe("");
  });

  it("chooses one option at a time and announces it", () => {
    renderBuilder();
    fireEvent.click(option("Roast chicken"));
    expect(option("Roast chicken").getAttribute("aria-pressed")).toBe("true");
    expect(status().textContent).toBe(
      format(ui.slides.meal.chosen, {
        item: "Roast chicken",
        course: "Main course",
      }),
    );
    fireEvent.click(option("Fish pie"));
    expect(option("Fish pie").getAttribute("aria-pressed")).toBe("true");
    expect(option("Roast chicken").getAttribute("aria-pressed")).toBe("false");
  });

  it("clears the choice when it is pressed again, and says so", () => {
    renderBuilder();
    fireEvent.click(option("Fish pie"));
    fireEvent.click(option("Fish pie"));
    expect(option("Fish pie").getAttribute("aria-pressed")).toBe("false");
    expect(status().textContent).toBe(
      format(ui.slides.meal.cleared, { course: "Main course" }),
    );
  });

  it("keeps the option's name when its picture fails", () => {
    renderBuilder({
      ...mainCourse,
      options: [
        {
          text: "Roast chicken",
          image: { ...picture("chicken"), alt: "Fixture chicken" },
        },
        { text: "Fish pie", image: picture("fish") },
      ],
    });
    fireEvent.error(screen.getByAltText("Fixture chicken"));
    expect(screen.queryByAltText("Fixture chicken")).toBeNull();
    expect(option("Fixture chicken Roast chicken")).toBeDefined();
  });

  it("needs a session to keep its choice in", () => {
    expect(() => render(<MealBuilder slide={mainCourse} />)).toThrow(
      "useSessionChoices() must be used inside a <SessionChoicesProvider>",
    );
  });

  it("renders supplied text as text, never as markup", () => {
    const { container } = renderBuilder({
      ...mainCourse,
      course: "<b>x</b>",
      prompt: "<i>y</i>",
      options: [
        { text: "<script>z()</script>", image: picture("a") },
        { text: "Fish pie", image: picture("b") },
      ],
    });
    expect(container.querySelector("b, i, script")).toBeNull();
    expect(screen.getByText("<b>x</b>")).toBeDefined();
  });
});

describe("meal builder editor fields", () => {
  it("allow as many choices as the schema does, each with a name and a picture", () => {
    const options = mealBuilderCmsFields.find(
      (field) => field.name === "options",
    );
    expect(options).toMatchObject({
      widget: "list",
      min: MIN_OPTIONS,
      max: MAX_OPTIONS,
    });
    expect(
      options?.widget === "list"
        ? options.fields.map((field) => field.name)
        : [],
    ).toEqual(["text", "image"]);
  });
});

describe("meal builder schema", () => {
  const check = (data: object) =>
    slideRegistry.slideSchema.safeParse({ ...mainCourse, ...data });
  const messages = (data: object) =>
    check(data).error?.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`,
    );
  const options = (count: number) =>
    Array.from({ length: count }, (_, n) => ({
      text: `Option ${String(n)}`,
      image: picture(String(n)),
    }));

  it("accepts two to six options, each with a picture", () => {
    expect(check({}).success).toBe(true);
    expect(check({ options: options(MAX_OPTIONS) }).success).toBe(true);
  });

  it.each([
    [{ course: " " }, "course: Course name must not be empty"],
    [{ prompt: " " }, "prompt: Question must not be empty"],
    [
      { options: options(1) },
      `options: A meal builder slide needs at least ${String(MIN_OPTIONS)} options`,
    ],
    [
      { options: options(MAX_OPTIONS + 1) },
      `options: A meal builder slide can have at most ${String(MAX_OPTIONS)} options`,
    ],
    [
      {
        options: [
          { text: "Tea", image: picture("a") },
          { text: "tea", image: picture("b") },
        ],
      },
      'options: Two options are both called "tea"; give each option its own name',
    ],
    [
      { options: [{ text: " ", image: picture("a") }, ...options(1)] },
      "options.0.text: Option name must not be empty",
    ],
  ])("rejects %j", (change, message) => {
    expect(messages(change)).toEqual([message]);
  });

  it("rejects an option without a picture, and unknown fields", () => {
    expect(check({ options: [{ text: "Tea" }, ...options(1)] }).success).toBe(
      false,
    );
    expect(check({ price: 1 }).success).toBe(false);
  });

  it("tells meal builder slides apart from others", () => {
    expect(isMealBuilder(mainCourse)).toBe(true);
    expect(isMealBuilder({ type: "meal-summary" })).toBe(false);
  });
});

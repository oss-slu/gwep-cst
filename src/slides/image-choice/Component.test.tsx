import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { slideRegistry } from "../registry.ts";
import { imageChoiceCmsFields } from "./cms.ts";
import { imageChoiceSlide } from "./index.ts";
import {
  MAX_CHOICES,
  MIN_CHOICES,
  type ImageChoiceSlideData,
} from "./schema.ts";

const ImageChoice = (await imageChoiceSlide.loadComponent()).default;

const picture = (alt: string) => ({
  src: "/media/test/landmark.png",
  alt,
  width: 1600,
  height: 1200,
});

const slide: ImageChoiceSlideData = {
  type: "image-choice",
  id: "places",
  prompt: "Fixture: which place would you visit?",
  choices: [
    { image: picture("Fixture beach"), caption: "The seaside" },
    { image: picture("Fixture mountain") },
    { image: picture("Fixture city"), caption: "" },
  ],
};

const choice = (name: RegExp) => screen.getByRole("button", { name });

describe("image choice slide", () => {
  it("shows the question and one button per picture, none chosen", () => {
    render(<ImageChoice slide={slide} />);
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Fixture: which place would you visit?",
      }),
    ).toBeDefined();
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(3);
    for (const button of buttons) {
      expect(button.getAttribute("aria-pressed")).toBe("false");
    }
    expect(screen.getByAltText("Fixture beach")).toBeDefined();
  });

  it("names each button by its description and caption; an empty caption is not shown", () => {
    const { container } = render(<ImageChoice slide={slide} />);
    expect(choice(/^Fixture beach The seaside$/)).toBeDefined();
    expect(choice(/^Fixture mountain$/)).toBeDefined();
    expect(container.querySelectorAll(".picture-button__caption")).toHaveLength(
      1,
    );
  });

  it("marks one choice at a time, and pressing it again clears it", () => {
    render(<ImageChoice slide={slide} />);
    fireEvent.click(choice(/beach/));
    expect(choice(/beach/).getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(choice(/mountain/));
    expect(choice(/mountain/).getAttribute("aria-pressed")).toBe("true");
    expect(choice(/beach/).getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(choice(/mountain/));
    expect(choice(/mountain/).getAttribute("aria-pressed")).toBe("false");
  });

  it("shows the description in place of a picture that fails, and keeps the button", () => {
    render(<ImageChoice slide={slide} />);
    fireEvent.error(screen.getByAltText("Fixture mountain"));
    expect(screen.queryByAltText("Fixture mountain")).toBeNull();
    expect(choice(/^Fixture mountain$/)).toBeDefined();
    fireEvent.click(choice(/mountain/));
    expect(choice(/mountain/).getAttribute("aria-pressed")).toBe("true");
  });

  it("starts with nothing chosen on another slide, even in the same place", () => {
    const { rerender } = render(<ImageChoice slide={slide} />);
    fireEvent.click(choice(/beach/));
    expect(choice(/beach/).getAttribute("aria-pressed")).toBe("true");

    rerender(<ImageChoice slide={{ ...slide, id: "other-places" }} />);
    expect(choice(/beach/).getAttribute("aria-pressed")).toBe("false");
  });

  it("loads a replaced picture afresh instead of keeping the old one's failure", () => {
    const { rerender } = render(<ImageChoice slide={slide} />);
    fireEvent.error(screen.getByAltText("Fixture mountain"));
    expect(screen.queryByAltText("Fixture mountain")).toBeNull();

    const replaced = {
      ...slide,
      choices: slide.choices.map((item, index) =>
        index === 1
          ? { image: { ...item.image, src: "/media/test/narrow.png" } }
          : item,
      ),
    };
    rerender(<ImageChoice slide={replaced} />);
    expect(screen.getByAltText("Fixture mountain")).toBeDefined();
  });

  it("renders supplied text as text, never as markup", () => {
    const { container } = render(
      <ImageChoice
        slide={{
          ...slide,
          prompt: "<b>bold</b>",
          choices: [
            { image: picture("A"), caption: "<script>x()</script>" },
            { image: picture("B") },
          ],
        }}
      />,
    );
    expect(container.querySelector("b, script")).toBeNull();
    expect(screen.getByText("<b>bold</b>")).toBeDefined();
    expect(screen.getByText("<script>x()</script>")).toBeDefined();
  });
});

describe("image choice editor fields", () => {
  const choices = imageChoiceCmsFields.find(
    (field) => field.name === "choices",
  );

  it("allow as many pictures as the schema does", () => {
    expect(choices).toMatchObject({
      widget: "list",
      min: MIN_CHOICES,
      max: MAX_CHOICES,
    });
  });

  it("always ask for a description, with no Decorative box", () => {
    const image =
      choices?.widget === "list"
        ? choices.fields.find((field) => field.name === "image")
        : undefined;
    const names =
      image?.widget === "object" ? image.fields.map((field) => field.name) : [];
    expect(names).toEqual(["src", "alt"]);
    const alt =
      image?.widget === "object"
        ? image.fields.find((field) => field.name === "alt")
        : undefined;
    expect(alt?.required).toBeUndefined();
  });
});

describe("image choice schema", () => {
  const two = [{ image: picture("A") }, { image: picture("B") }];
  const check = (data: object) =>
    slideRegistry.slideSchema.safeParse({
      type: "image-choice",
      id: "places",
      prompt: "A question?",
      choices: two,
      ...data,
    });
  const messages = (data: object) =>
    check(data).error?.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`,
    );

  it("accepts two to six pictures, with or without captions", () => {
    expect(check({}).success).toBe(true);
    expect(
      check({
        choices: Array.from({ length: MAX_CHOICES }, (_, n) => ({
          image: picture(`Picture ${String(n)}`),
          caption: "Words",
        })),
      }).success,
    ).toBe(true);
  });

  it("trims the question and captions", () => {
    expect(
      check({
        prompt: "  Spaced?  ",
        choices: [{ image: picture("A"), caption: " Sea " }, ...two.slice(1)],
      }).data,
    ).toMatchObject({ prompt: "Spaced?", choices: [{ caption: "Sea" }, {}] });
  });

  it.each([
    [{ prompt: " " }, "prompt: Question must not be empty"],
    [
      { choices: two.slice(0, 1) },
      `choices: A picture choice slide needs at least ${String(MIN_CHOICES)} pictures`,
    ],
    [
      {
        choices: Array.from({ length: MAX_CHOICES + 1 }, () => ({
          image: picture("P"),
        })),
      },
      `choices: A picture choice slide can have at most ${String(MAX_CHOICES)} pictures`,
    ],
    [
      { choices: [{ image: { ...picture("A"), alt: "" } }, two[1]] },
      "choices.0.image.alt: Alt text is required unless the image is marked decorative",
    ],
    [
      {
        choices: [{ image: { ...picture(""), decorative: true } }, two[1]],
      },
      "choices.0.image.decorative: A picture to choose needs a description, so it cannot be decorative",
    ],
  ])("rejects %j", (change, message) => {
    expect(messages(change)).toEqual([message]);
  });

  it("rejects unknown fields", () => {
    expect(check({ answer: "B" }).success).toBe(false);
    expect(
      check({ choices: [{ image: picture("A"), correct: true }, two[1]] })
        .success,
    ).toBe(false);
  });
});

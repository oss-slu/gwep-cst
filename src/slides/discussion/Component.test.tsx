import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ui } from "../../app/copy.ts";
import { slideRegistry } from "../registry.ts";
import { discussionSlide } from "./index.ts";
import { MAX_FOLLOW_UPS, type DiscussionSlideData } from "./schema.ts";

const Discussion = (await discussionSlide.loadComponent()).default;

const slide: DiscussionSlideData = {
  type: "discussion",
  id: "school",
  prompt: "Fixture discussion question?",
  image: {
    src: "/media/test/landmark.png",
    alt: "Fixture picture description",
    width: 1600,
    height: 1200,
  },
  followUps: [{ text: "Fixture follow-up one?" }, { text: "Fixture two?" }],
};

const button = () => screen.getByRole("button", { name: /more questions/ });

describe("discussion slide", () => {
  it("shows the question and picture, and keeps the follow-ups off the page", () => {
    render(<Discussion slide={slide} />);
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Fixture discussion question?",
      }),
    ).toBeDefined();
    expect(screen.getByAltText("Fixture picture description")).toBeDefined();
    expect(screen.queryByText("Fixture follow-up one?")).toBeNull();
    expect(
      screen.getByRole("button", { name: ui.slides.discussion.show }),
    ).toBe(button());
    expect(button().getAttribute("aria-expanded")).toBe("false");
  });

  it("toggles all follow-ups together in a polite live region, keeping focus on the button", () => {
    render(<Discussion slide={slide} />);
    button().focus();
    fireEvent.click(button());

    const items = screen.getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Fixture follow-up one?",
      "Fixture two?",
    ]);
    expect(items[0]?.closest("[aria-live='polite']")?.id).toBe(
      button().getAttribute("aria-controls"),
    );
    expect(button().getAttribute("aria-expanded")).toBe("true");
    expect(
      screen.getByRole("button", { name: ui.slides.discussion.hide }),
    ).toBe(button());
    expect(document.activeElement).toBe(button());

    fireEvent.click(button());
    expect(screen.queryByRole("listitem")).toBeNull();
    expect(button().getAttribute("aria-expanded")).toBe("false");
  });

  it("shows only the question when there is no picture and no follow-up", () => {
    const { container } = render(
      <Discussion
        slide={{ type: "discussion", id: "plain", prompt: "Only a question?" }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Only a question?" })).toBe(
      container.querySelector("h2"),
    );
    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("treats an empty follow-up list like none", () => {
    render(<Discussion slide={{ ...slide, followUps: [] }} />);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("renders supplied text as text, never as markup", () => {
    const { container } = render(
      <Discussion
        slide={{
          ...slide,
          prompt: "<b>bold</b>",
          followUps: [{ text: "<script>x()</script>" }],
        }}
      />,
    );
    fireEvent.click(button());
    expect(container.querySelector("b, script")).toBeNull();
    expect(screen.getByText("<b>bold</b>")).toBeDefined();
    expect(screen.getByText("<script>x()</script>")).toBeDefined();
  });
});

describe("discussion schema", () => {
  const check = (data: object) =>
    slideRegistry.slideSchema.safeParse({
      type: "discussion",
      id: "school",
      prompt: "A question?",
      ...data,
    });
  const messages = (data: object) =>
    check(data).error?.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`,
    );

  it("accepts a question alone, or with a picture and follow-ups", () => {
    expect(check({}).success).toBe(true);
    const { image, followUps } = slide;
    expect(check({ image, followUps }).success).toBe(true);
  });

  it("trims the question and follow-ups", () => {
    const result = check({
      prompt: "  Spaced?  ",
      followUps: [{ text: " Next? " }],
    });
    expect(result.data).toMatchObject({
      prompt: "Spaced?",
      followUps: [{ text: "Next?" }],
    });
  });

  it.each([
    [{ prompt: " " }, "prompt: Question must not be empty"],
    [
      { followUps: [{ text: "" }] },
      "followUps.0.text: Follow-up question must not be empty",
    ],
    [
      {
        followUps: Array.from({ length: MAX_FOLLOW_UPS + 1 }, () => ({
          text: "Q?",
        })),
      },
      `followUps: A discussion slide can have at most ${String(MAX_FOLLOW_UPS)} follow-up questions`,
    ],
    [
      { image: { ...slide.image, alt: "" } },
      "image.alt: Alt text is required unless the image is marked decorative",
    ],
  ])("rejects %j", (change, message) => {
    expect(messages(change)).toEqual([message]);
  });

  it("rejects unknown fields", () => {
    expect(check({ answer: "No answers here" }).success).toBe(false);
    expect(check({ followUps: [{ text: "Q?", extra: true }] }).success).toBe(
      false,
    );
  });
});

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { format, ui } from "../../app/copy.ts";
import { slideRegistry } from "../registry.ts";
import { quizCmsFields } from "./cms.ts";
import { quizSlide } from "./index.ts";
import { MAX_OPTIONS, MIN_OPTIONS, type QuizSlideData } from "./schema.ts";

const Quiz = (await quizSlide.loadComponent()).default;

const slide: QuizSlideData = {
  type: "quiz",
  id: "minutes",
  prompt: "Fixture: how many minutes are in an hour?",
  options: [{ text: "30" }, { text: "60", correct: true }, { text: "100" }],
  explanation: "Fixture explanation.",
};

const option = (text: string) =>
  screen.getByRole("button", { name: new RegExp(`^${text}`) });
const revealButton = () =>
  screen.getByRole("button", { name: /^(Reveal|Hide) answer$/ });
const answerText = format(ui.slides.quiz.answer, { answer: "60" });

describe("quiz slide", () => {
  it("shows the question and options, nothing guessed and the answer hidden", () => {
    render(<Quiz slide={slide} />);
    expect(
      screen.getByRole("heading", {
        level: 2,
        name: "Fixture: how many minutes are in an hour?",
      }),
    ).toBeDefined();
    for (const text of ["30", "60", "100"]) {
      expect(option(text).getAttribute("aria-pressed")).toBe("false");
    }
    expect(revealButton().getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText(answerText, { exact: false })).toBeNull();
    // No option is named as the right one before the reveal.
    expect(option("60").getAttribute("class")).toBe("quiz__option");
  });

  it("marks one guess at a time; pressing it again clears it", () => {
    render(<Quiz slide={slide} />);
    fireEvent.click(option("30"));
    expect(option("30").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(option("100"));
    expect(option("100").getAttribute("aria-pressed")).toBe("true");
    expect(option("30").getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(option("100"));
    expect(option("100").getAttribute("aria-pressed")).toBe("false");
  });

  it("reveals the answer with words on the right option and a polite announcement, keeping the guess", () => {
    render(<Quiz slide={slide} />);
    fireEvent.click(option("30"));
    revealButton().focus();
    fireEvent.click(revealButton());

    expect(revealButton().getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(revealButton());
    expect(option("60").getAttribute("class")).toContain(
      "quiz__option--correct",
    );
    const label = option("60").querySelector(".quiz__correct");
    expect(label?.getAttribute("aria-hidden")).toBe("false");
    expect(label?.textContent).toContain(ui.slides.quiz.correct);
    expect(
      option("30").querySelector(".quiz__correct")?.getAttribute("aria-hidden"),
    ).toBe("true");
    expect(option("30").getAttribute("aria-pressed")).toBe("true");

    const announced = screen.getByText(`${answerText} Fixture explanation.`);
    expect(announced.closest("[aria-live='polite']")?.id).toBe(
      revealButton().getAttribute("aria-controls"),
    );

    fireEvent.click(revealButton());
    expect(screen.queryByText(answerText, { exact: false })).toBeNull();
    expect(option("60").getAttribute("class")).toBe("quiz__option");
  });

  it("announces the answer alone when there is no explanation", () => {
    render(<Quiz slide={{ ...slide, explanation: "" }} />);
    fireEvent.click(revealButton());
    expect(screen.getByText(answerText).textContent).toBe(answerText);
  });

  it("starts fresh on another slide: no guess, answer hidden", () => {
    const { rerender } = render(<Quiz slide={slide} />);
    fireEvent.click(option("30"));
    fireEvent.click(revealButton());
    rerender(<Quiz slide={{ ...slide, id: "other" }} />);
    expect(option("30").getAttribute("aria-pressed")).toBe("false");
    expect(revealButton().getAttribute("aria-expanded")).toBe("false");
  });

  it("leaves out an option picture that fails, keeping the option", () => {
    const picture = {
      src: "/media/test/landmark.png",
      alt: "Fixture clock",
      width: 1600,
      height: 1200,
    };
    render(
      <Quiz
        slide={{
          ...slide,
          options: [
            { text: "60", image: picture, correct: true },
            { text: "30" },
          ],
        }}
      />,
    );
    fireEvent.error(screen.getByAltText("Fixture clock"));
    expect(screen.queryByAltText("Fixture clock")).toBeNull();
    expect(option("60")).toBeDefined();
  });

  it("renders supplied text as text, never as markup", () => {
    const { container } = render(
      <Quiz
        slide={{
          ...slide,
          prompt: "<b>bold</b>",
          options: [
            { text: "<i>x</i>", correct: true },
            { text: "<script>x()</script>" },
          ],
        }}
      />,
    );
    fireEvent.click(revealButton());
    expect(container.querySelector("b, i, script")).toBeNull();
    expect(screen.getByText("<b>bold</b>")).toBeDefined();
  });
});

describe("quiz editor fields", () => {
  const options = quizCmsFields.find((field) => field.name === "options");

  it("allow as many options as the schema does, each with a right-answer checkbox", () => {
    expect(options).toMatchObject({
      widget: "list",
      min: MIN_OPTIONS,
      max: MAX_OPTIONS,
    });
    const names =
      options?.widget === "list"
        ? options.fields.map((field) => field.name)
        : [];
    expect(names).toEqual(["text", "image", "correct"]);
  });
});

describe("quiz schema", () => {
  const two = [{ text: "A", correct: true }, { text: "B" }];
  const check = (data: object) =>
    slideRegistry.slideSchema.safeParse({
      type: "quiz",
      id: "q",
      prompt: "A question?",
      options: two,
      ...data,
    });
  const messages = (data: object) =>
    check(data).error?.issues.map(
      (issue) => `${issue.path.join(".")}: ${issue.message}`,
    );

  it("accepts two to six options with exactly one marked correct", () => {
    expect(check({}).success).toBe(true);
    expect(
      check({
        options: Array.from({ length: MAX_OPTIONS }, (_, n) => ({
          text: `Option ${String(n)}`,
          ...(n === 0 ? { correct: true } : {}),
        })),
        explanation: "Because.",
      }).success,
    ).toBe(true);
  });

  it.each([
    [{ prompt: " " }, "prompt: Question must not be empty"],
    [
      { options: [{ text: "A", correct: true }] },
      `options: A quiz slide needs at least ${String(MIN_OPTIONS)} options`,
    ],
    [
      {
        options: Array.from({ length: MAX_OPTIONS + 1 }, (_, n) => ({
          text: "X",
          ...(n === 0 ? { correct: true } : {}),
        })),
      },
      `options: A quiz slide can have at most ${String(MAX_OPTIONS)} options`,
    ],
    [
      { options: [{ text: "A" }, { text: "B" }] },
      "options: Tick This is the right answer on one option",
    ],
    [
      {
        options: [
          { text: "A", correct: true },
          { text: "B", correct: true },
        ],
      },
      "options: Tick This is the right answer on only one option",
    ],
    [
      { options: [{ text: " ", correct: true }, { text: "B" }] },
      "options.0.text: Option text must not be empty",
    ],
    [
      {
        options: [
          {
            text: "A",
            correct: true,
            image: {
              src: "/media/test/landmark.png",
              alt: "",
              width: 1600,
              height: 1200,
            },
          },
          { text: "B" },
        ],
      },
      "options.0.image.alt: Alt text is required unless the image is marked decorative",
    ],
  ])("rejects %j", (change, message) => {
    expect(messages(change)).toEqual([message]);
  });

  it("rejects unknown fields", () => {
    expect(check({ score: 1 }).success).toBe(false);
    expect(
      check({
        options: [{ text: "A", correct: true, points: 1 }, { text: "B" }],
      }).success,
    ).toBe(false);
  });
});

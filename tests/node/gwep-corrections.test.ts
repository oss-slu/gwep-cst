import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// GWEP's correction (docs/PROJECT_CONTEXT.md section 10): the Number Games
// question about the Beatles song "When I'm ___" must reveal 64, not 65.
// Staff edit this session, so the rule applies only while such a question
// exists: if GWEP removes it, nothing here stops them publishing.

interface NumberGamesSlide {
  readonly type: string;
  readonly id: string;
  readonly prompt?: string;
  readonly answer?: string;
  readonly options?: readonly {
    readonly text: string;
    readonly correct?: boolean;
  }[];
}

const WHEN_IM = /when i['’]m/i;

/** The answer a slide reveals: a quiz's marked option or a reveal's answer. */
function revealedAnswer(slide: NumberGamesSlide): string | undefined {
  if (slide.type === "quiz") {
    return slide.options
      ?.find((option) => option.correct === true)
      ?.text.trim();
  }
  return slide.answer?.trim();
}

function whenImAnswers(slides: readonly NumberGamesSlide[]) {
  return slides
    .filter((slide) => WHEN_IM.test(slide.prompt ?? ""))
    .map((slide) => ({ id: slide.id, answer: revealedAnswer(slide) }));
}

describe("GWEP corrections in the content", () => {
  it('every Number Games "When I\'m ___" question reveals 64', () => {
    const session = JSON.parse(
      readFileSync("content/sessions/number-games.json", "utf8"),
    ) as { slides: NumberGamesSlide[] };
    for (const { id, answer } of whenImAnswers(session.slides)) {
      expect(answer, `Number Games slide "${id}"`).toBe("64");
    }
  });

  it("checks quiz and reveal slides, and passes when there is no such question", () => {
    expect(
      whenImAnswers([
        {
          type: "quiz",
          id: "a",
          prompt: 'Finish the song title "When I\'m ___"',
          options: [{ text: "65" }, { text: " 64 ", correct: true }],
        },
        { type: "reveal", id: "b", prompt: "When I’m ___?", answer: "65" },
        { type: "reveal", id: "c", prompt: "Another question", answer: "1" },
      ]),
    ).toEqual([
      { id: "a", answer: "64" },
      { id: "b", answer: "65" },
    ]);
    expect(whenImAnswers([])).toEqual([]);
  });
});

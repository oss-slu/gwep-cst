import { useId, useState } from "react";
import { format, ui } from "../../app/copy.ts";
import { ShowHideButton } from "../../ui/ShowHideButton.tsx";
import { IMAGE_SIZES, srcSet } from "../image/sources.ts";
import type { SlideProps } from "../types.ts";
import type { QuizSlideData } from "./schema.ts";
import "../slides.css";
import "./quiz.css";

type Option = QuizSlideData["options"][number];

/**
 * A question with options. The group may mark a guess by pressing an option
 * (pressing it again clears it); nothing is scored or saved. Reveal answer
 * marks the right option with words and a check mark, and announces the
 * answer and any explanation politely.
 */
export default function QuizSlide({ slide }: SlideProps<QuizSlideData>) {
  return (
    <section className="slide quiz">
      <h2 className="slide__heading">{slide.prompt}</h2>
      {/* Keyed by slide, so a guess or a revealed answer never carries over
          to another slide, whoever renders this one. */}
      <Quiz key={slide.id} slide={slide} />
    </section>
  );
}

function Quiz({ slide }: { readonly slide: QuizSlideData }) {
  const answerId = useId();
  const [guess, setGuess] = useState<number | undefined>(undefined);
  const [revealed, setRevealed] = useState(false);
  // The schema guarantees exactly one option is marked correct.
  const answer = slide.options.find((option) => option.correct === true);
  const explanation = slide.explanation ?? "";

  return (
    <>
      <ul className="quiz__options">
        {slide.options.map((option, index) => (
          <li key={`${String(index)} ${option.text}`}>
            <OptionButton
              option={option}
              pressed={guess === index}
              marked={revealed && option.correct === true}
              onPress={() => {
                setGuess((current) => (current === index ? undefined : index));
              }}
            />
          </li>
        ))}
      </ul>
      <ShowHideButton
        shown={revealed}
        controls={answerId}
        show={ui.slides.reveal.show}
        hide={ui.slides.reveal.hide}
        onToggle={() => {
          setRevealed((shown) => !shown);
        }}
      />
      <div id={answerId} className="quiz__answer" aria-live="polite">
        {revealed && answer !== undefined && (
          <p className="slide__text">
            {format(ui.slides.quiz.answer, { answer: answer.text })}
            {explanation !== "" && ` ${explanation}`}
          </p>
        )}
      </div>
    </>
  );
}

function OptionButton({
  option,
  pressed,
  marked,
  onPress,
}: {
  readonly option: Option;
  readonly pressed: boolean;
  /** True once the answer is revealed, on the right option. */
  readonly marked: boolean;
  readonly onPress: () => void;
}) {
  const { image } = option;
  // A picture that fails is left out: the option's text still names it.
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      className={marked ? "quiz__option quiz__option--correct" : "quiz__option"}
      aria-pressed={pressed}
      onClick={onPress}
    >
      {image !== undefined && !failed && (
        <img
          className="quiz__picture"
          src={image.src}
          srcSet={image.variants === undefined ? undefined : srcSet(image)}
          sizes={IMAGE_SIZES}
          width={image.width}
          height={image.height}
          alt={image.alt}
          onError={() => {
            setFailed(true);
          }}
        />
      )}{" "}
      <span className="quiz__text">{option.text}</span>{" "}
      {/* Always laid out, so revealing the answer never resizes the option;
          only shown (and read) on the right option once revealed. */}
      <span className="quiz__correct" aria-hidden={!marked}>
        <span aria-hidden="true">✓ </span>
        {ui.slides.quiz.correct}
      </span>
    </button>
  );
}

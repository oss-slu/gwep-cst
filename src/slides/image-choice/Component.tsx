import { useState } from "react";
import { IMAGE_SIZES, srcSet } from "../image/sources.ts";
import type { SlideProps } from "../types.ts";
import type { ImageChoiceSlideData } from "./schema.ts";
import "../slides.css";
import "./image-choice.css";

type Choice = ImageChoiceSlideData["choices"][number];

/**
 * A question with pictures to choose from. Each picture is a toggle button:
 * pressing it marks it chosen (and any other one not), pressing it again
 * clears the choice. Nothing is saved; the choice lasts while the slide is
 * shown.
 */
export default function ImageChoiceSlide({
  slide,
}: SlideProps<ImageChoiceSlideData>) {
  return (
    <section className="slide image-choice">
      <h2 className="slide__heading">{slide.prompt}</h2>
      {/* Keyed by slide, so a choice never carries over to another slide,
          whoever renders this one. */}
      <Choices key={slide.id} choices={slide.choices} />
    </section>
  );
}

function Choices({ choices }: { readonly choices: readonly Choice[] }) {
  const [chosen, setChosen] = useState<number | undefined>(undefined);
  return (
    <ul className="image-choice__grid">
      {choices.map((choice, index) => (
        // Keyed by picture too, so a replaced picture is loaded afresh
        // rather than keeping the old one's failure.
        <li key={`${String(index)} ${choice.image.src}`}>
          <ChoiceButton
            choice={choice}
            pressed={chosen === index}
            onPress={() => {
              setChosen((current) => (current === index ? undefined : index));
            }}
          />
        </li>
      ))}
    </ul>
  );
}

/**
 * The picture inside a button. If it fails to load, its description takes
 * its place, so the choice keeps its name and can still be pressed. (The
 * slide picture's own Load again button cannot go inside a button.)
 */
function ChoiceButton({
  choice,
  pressed,
  onPress,
}: {
  readonly choice: Choice;
  readonly pressed: boolean;
  readonly onPress: () => void;
}) {
  const [failed, setFailed] = useState(false);
  const { image } = choice;
  const caption = choice.caption ?? "";

  return (
    <button
      type="button"
      className="image-choice__button"
      aria-pressed={pressed}
      onClick={onPress}
    >
      {failed ? (
        <span className="image-choice__failed">{image.alt}</span>
      ) : (
        <img
          className="image-choice__picture"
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
      )}
      {/* The space keeps the description and caption apart in the button's
          name ("Beach The seaside", not "BeachThe seaside"); the flex
          layout does not show it. */}
      {caption !== "" && (
        <>
          {" "}
          <span className="image-choice__caption">{caption}</span>
        </>
      )}
      {/* Chosen is shown by the thick border and this mark, not by colour
          alone; aria-pressed tells screen readers. */}
      <span className="image-choice__mark" aria-hidden="true">
        ✓
      </span>
    </button>
  );
}

import { useState } from "react";
import { PictureButton } from "../image/PictureButton.tsx";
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
    <ul className="picture-grid">
      {choices.map((choice, index) => (
        // Keyed by picture too, so a replaced picture is loaded afresh
        // rather than keeping the old one's failure.
        <li key={`${String(index)} ${choice.image.src}`}>
          <PictureButton
            image={choice.image}
            caption={choice.caption ?? ""}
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

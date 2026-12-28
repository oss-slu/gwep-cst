import { useState } from "react";
import { format, ui } from "../../app/copy.ts";
import { PictureButton } from "../image/PictureButton.tsx";
import { useSessionChoices } from "../session-choices.tsx";
import type { SlideProps } from "../types.ts";
import type { MealBuilderSlideData } from "./schema.ts";
import "../slides.css";
import "./meal-builder.css";

/**
 * One course of the meal: the group picks one food or drink. Pressing it
 * again clears the choice. The choice is kept for the rest of the session,
 * so the meal summary can show it, and is forgotten when the session
 * closes.
 */
export default function MealBuilderSlide({
  slide,
}: SlideProps<MealBuilderSlideData>) {
  return (
    <section className="slide meal-builder">
      <p className="meal-builder__course">{slide.course}</p>
      <h2 className="slide__heading">{slide.prompt}</h2>
      {/* Keyed by slide, so the announcement never carries over. */}
      <Options key={slide.id} slide={slide} />
    </section>
  );
}

function Options({ slide }: { readonly slide: MealBuilderSlideData }) {
  const { chosen, choose } = useSessionChoices();
  const current = chosen(slide.id);
  const [message, setMessage] = useState("");

  function press(index: number) {
    const option = slide.options[index];
    if (option === undefined) return;
    if (current === index) {
      choose(slide.id, undefined);
      setMessage(format(ui.slides.meal.cleared, { course: slide.course }));
    } else {
      choose(slide.id, index);
      setMessage(
        format(ui.slides.meal.chosen, {
          item: option.text,
          course: slide.course,
        }),
      );
    }
  }

  return (
    <>
      <ul className="picture-grid">
        {slide.options.map((option, index) => (
          // Keyed by picture too, so a replaced picture is loaded afresh
          // rather than keeping the old one's failure.
          <li key={`${String(index)} ${option.image.src}`}>
            <PictureButton
              image={option.image}
              caption={option.text}
              pressed={current === index}
              onPress={() => {
                press(index);
              }}
            />
          </li>
        ))}
      </ul>
      <p className="slide__text meal-builder__status" role="status">
        {message}
      </p>
    </>
  );
}

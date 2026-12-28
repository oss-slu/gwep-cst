import { useState } from "react";
import { ui } from "../../app/copy.ts";
import { IMAGE_SIZES, srcSet } from "../image/sources.ts";
import { isMealBuilder, type MealOption } from "../meal-builder/schema.ts";
import { useSessionChoices } from "../session-choices.tsx";
import type { SlideProps } from "../types.ts";
import type { MealSummarySlideData } from "./schema.ts";
import "../slides.css";
import "./meal-summary.css";

/**
 * The whole meal together: for every meal builder slide before this one,
 * its course and the food or drink the group chose, or plainly that
 * nothing was chosen.
 */
export default function MealSummarySlide({
  slide,
}: SlideProps<MealSummarySlideData>) {
  const { slides, chosen } = useSessionChoices();
  const position = slides.findIndex((other) => other.id === slide.id);
  const courses = slides.slice(0, Math.max(position, 0)).filter(isMealBuilder);

  return (
    <section className="slide meal-summary">
      <h2 className="slide__heading">{slide.heading}</h2>
      <ul className="meal-summary__courses">
        {courses.map((course) => {
          const index = chosen(course.id);
          const option =
            index === undefined ? undefined : course.options[index];
          return (
            <li key={course.id} className="meal-summary__course">
              <h3 className="meal-summary__name">{course.course}</h3>
              {option === undefined ? (
                <p className="meal-summary__skipped">
                  {ui.slides.meal.skipped}
                </p>
              ) : (
                <ChosenOption key={option.image.src} option={option} />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ChosenOption({ option }: { readonly option: MealOption }) {
  const { image } = option;
  // A picture that fails is left out: the name still says what was chosen.
  const [failed, setFailed] = useState(false);
  return (
    <>
      {!failed && (
        <img
          className="meal-summary__picture"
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
      <p className="meal-summary__chosen">{option.text}</p>
    </>
  );
}

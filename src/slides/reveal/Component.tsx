import { useId, useState } from "react";
import { ui } from "../../app/copy.ts";
import { ShowHideButton } from "../../ui/ShowHideButton.tsx";
import { SlideImage } from "../image/SlideImage.tsx";
import type { SlideProps } from "../types.ts";
import type { RevealSlideData } from "./schema.ts";
import "../slides.css";
import "./reveal.css";

/**
 * A question with a picture. The answer is not on the page until the
 * facilitator presses Reveal answer; pressing again hides it. Focus stays
 * on the button, and the answer is announced politely when it appears.
 */
export default function RevealSlide({ slide }: SlideProps<RevealSlideData>) {
  const answerId = useId();
  const [revealed, setRevealed] = useState(false);
  const { show, hide } = ui.slides.reveal;

  return (
    <section className="slide reveal">
      <h2 className="slide__heading">{slide.prompt}</h2>
      <SlideImage image={slide.image} />
      <ShowHideButton
        shown={revealed}
        controls={answerId}
        show={show}
        hide={hide}
        onToggle={() => {
          setRevealed((shown) => !shown);
        }}
      />
      <div id={answerId} className="reveal__answer" aria-live="polite">
        {revealed && <p className="slide__text">{slide.answer}</p>}
      </div>
    </section>
  );
}

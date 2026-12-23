import { useId, useState } from "react";
import { ui } from "../../app/copy.ts";
import { SlideImage } from "../image/SlideImage.tsx";
import type { SlideProps } from "../types.ts";
import type { DiscussionSlideData } from "./schema.ts";
import "../slides.css";
import "./discussion.css";

/**
 * A question for the group to talk about, with an optional picture. Any
 * follow-up questions stay off the page until the facilitator presses Show
 * more questions; they then appear together and are announced politely.
 */
export default function DiscussionSlide({
  slide,
}: SlideProps<DiscussionSlideData>) {
  const followUps = slide.followUps ?? [];

  return (
    <section className="slide discussion">
      <h2 className="slide__heading">{slide.prompt}</h2>
      {slide.image && <SlideImage image={slide.image} />}
      {followUps.length > 0 && (
        <FollowUps questions={followUps.map((followUp) => followUp.text)} />
      )}
    </section>
  );
}

function FollowUps({ questions }: { readonly questions: readonly string[] }) {
  const listId = useId();
  const [shown, setShown] = useState(false);
  const { show, hide } = ui.slides.discussion;

  return (
    <>
      <button
        type="button"
        className="button discussion__toggle"
        aria-expanded={shown}
        aria-controls={listId}
        onClick={() => {
          setShown((visible) => !visible);
        }}
      >
        {/* Both labels share one cell, as on the Reveal slide, so the button
            keeps its width. The hidden label is left out of its name. */}
        <span
          className={shown ? "discussion__label--hidden" : undefined}
          aria-hidden={shown}
        >
          {show}
        </span>
        <span
          className={shown ? undefined : "discussion__label--hidden"}
          aria-hidden={!shown}
        >
          {hide}
        </span>
      </button>
      <div id={listId} className="discussion__follow-ups" aria-live="polite">
        {shown && (
          <ul>
            {questions.map((question, index) => (
              <li key={index} className="slide__text">
                {question}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

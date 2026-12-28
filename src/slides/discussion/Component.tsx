import { useId, useState } from "react";
import { ui } from "../../app/copy.ts";
import { ShowHideButton } from "../../ui/ShowHideButton.tsx";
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
      <ShowHideButton
        shown={shown}
        controls={listId}
        show={show}
        hide={hide}
        onToggle={() => {
          setShown((visible) => !visible);
        }}
      />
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

import "./show-hide-button.css";

/**
 * A button that shows or hides another part of the slide (an answer, more
 * questions). Both labels share one grid cell, so the button keeps the width
 * of the longer one and does not move when its label changes; the hidden
 * label is left out of the button's name. Focus stays on the button.
 */
export function ShowHideButton({
  shown,
  controls,
  show,
  hide,
  onToggle,
}: {
  readonly shown: boolean;
  /** The id of the element it shows or hides. */
  readonly controls: string;
  readonly show: string;
  readonly hide: string;
  readonly onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="button show-hide"
      aria-expanded={shown}
      aria-controls={controls}
      onClick={onToggle}
    >
      <span
        className={shown ? "show-hide__label--hidden" : undefined}
        aria-hidden={shown}
      >
        {show}
      </span>
      <span
        className={shown ? undefined : "show-hide__label--hidden"}
        aria-hidden={!shown}
      >
        {hide}
      </span>
    </button>
  );
}

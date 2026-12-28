import { useState } from "react";
import type { Image } from "../../content/schema.ts";
import { IMAGE_SIZES, srcSet } from "./sources.ts";
import "./picture-button.css";

/**
 * A picture inside a toggle button, with optional words under it: chosen
 * shows a thicker border and a check mark, not colour alone, and
 * aria-pressed tells screen readers. If the picture fails to load, its
 * description takes its place, so the button keeps its name and can still
 * be pressed. (A slide picture's own Load again button cannot go inside a
 * button.) Used by the picture choice and meal builder slides.
 */
export function PictureButton({
  image,
  caption,
  pressed,
  onPress,
}: {
  readonly image: Image;
  /** Shown under the picture when it is not empty. */
  readonly caption: string;
  readonly pressed: boolean;
  readonly onPress: () => void;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <button
      type="button"
      className="picture-button"
      aria-pressed={pressed}
      onClick={onPress}
    >
      {failed ? (
        image.alt !== "" && (
          <span className="picture-button__failed">{image.alt}</span>
        )
      ) : (
        <img
          className="picture-button__picture"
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
          <span className="picture-button__caption">{caption}</span>
        </>
      )}
      <span className="picture-button__mark" aria-hidden="true">
        ✓
      </span>
    </button>
  );
}

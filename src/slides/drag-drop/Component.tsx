import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { format, ui } from "../../app/copy.ts";
import { ShowHideButton } from "../../ui/ShowHideButton.tsx";
import { IMAGE_SIZES, srcSet } from "../image/sources.ts";
import type { SlideProps } from "../types.ts";
import { usePointerDrag } from "./pointer-drag.ts";
import type { DragDropSlideData } from "./schema.ts";
import { startingOrder, type Item } from "./starting-order.ts";
import "../slides.css";
import "./drag-drop.css";

const text = ui.slides.dragDrop;

/** Where an item is: a group's index, or undefined while still to sort. */
type Place = number | undefined;

interface AreaInfo {
  readonly place: Place;
  readonly name: string;
}

/**
 * Sorting items into groups. Press an item to pick it up, then press
 * "Put in <group>" to place it; dragging does the same. Nothing is scored,
 * marked wrong or saved. Reveal answer shows every item in its right group;
 * Start again puts every item back.
 */
export default function DragDropSlide({
  slide,
}: SlideProps<DragDropSlideData>) {
  return (
    <section className="slide drag-drop">
      <h2 className="slide__heading">{slide.prompt}</h2>
      {/* Keyed by slide, so no sorting carries over to another slide. */}
      <Sorting key={slide.id} slide={slide} />
    </section>
  );
}

function Sorting({ slide }: { readonly slide: DragDropSlideData }) {
  const [items] = useState(() => startingOrder(slide.groups));
  const [places, setPlaces] = useState<readonly Place[]>(() =>
    items.map(() => undefined),
  );
  const [held, setHeld] = useState<number | undefined>(undefined);
  const [revealed, setRevealed] = useState(false);
  const [message, setMessage] = useState("");
  const answerId = useId();

  const tray: AreaInfo = { place: undefined, name: text.tray };
  const groupAreas = slide.groups.map((group, index): AreaInfo => ({
    place: index,
    name: group.name,
  }));
  // In page order: Still to sort, then the groups.
  const areas = [tray, ...groupAreas];
  const areaElements = useRef<(HTMLElement | null)[]>([]);
  const itemButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const targetButtons = useRef<(HTMLButtonElement | null)[]>([]);
  const startAgainButton = useRef<HTMLButtonElement>(null);

  // Focus moves after the render that enables or moves its target.
  const focusNext = useRef<(() => HTMLElement | null) | null>(null);
  useEffect(() => {
    focusNext.current?.()?.focus();
    focusNext.current = null;
  });

  const shown = revealed ? items.map((item) => item.group) : places;
  const nameOf = (place: Place) =>
    place === undefined ? text.tray : (slide.groups[place]?.name ?? "");

  function move(index: number, place: Place) {
    const item = items[index];
    if (item === undefined) return;
    const next = places.map((current, n) => (n === index ? place : current));
    setPlaces(next);
    setHeld(undefined);
    setMessage(
      place === undefined
        ? format(text.returned, { item: item.text })
        : format(text.moved, { item: item.text, group: nameOf(place) }),
    );
    return next;
  }

  function pressItem(index: number) {
    const item = items[index];
    if (item === undefined) return;
    if (held === index) {
      setHeld(undefined);
      setMessage(text.cancelled);
      return;
    }
    setHeld(index);
    setMessage(format(text.pickedUp, { item: item.text }));
    // The first group the item can go to: not the one it is already in.
    const first = areas.findIndex(
      (area, n) => n > 0 && area.place !== places[index],
    );
    focusNext.current = () => targetButtons.current[first] ?? null;
  }

  function placeHeld(place: Place) {
    if (held === undefined) return;
    const next = move(held, place);
    const unsorted = next?.findIndex((current) => current === undefined) ?? -1;
    focusNext.current = () =>
      unsorted === -1
        ? startAgainButton.current
        : (itemButtons.current[unsorted] ?? null);
  }

  function dropAt(index: number, x: number, y: number) {
    const area = areaElements.current.findIndex((element) => {
      const box = element?.getBoundingClientRect();
      return (
        box !== undefined &&
        x >= box.left &&
        x <= box.right &&
        y >= box.top &&
        y <= box.bottom
      );
    });
    const place = areas[area]?.place;
    if (area === -1 || place === places[index]) {
      setHeld(undefined);
      return;
    }
    move(index, place);
  }

  function renderArea(area: AreaInfo, areaIndex: number) {
    const placed = items.flatMap((item, index) =>
      shown[index] === area.place ? [{ item, index }] : [],
    );
    return (
      <Area
        key={areaIndex}
        id={`${answerId}-${String(areaIndex)}`}
        name={area.name}
        tray={area.place === undefined}
        target={
          area.place === undefined
            ? text.putBack
            : format(text.putIn, { group: area.name })
        }
        canPlace={
          !revealed && held !== undefined && places[held] !== area.place
        }
        areaRef={(element) => {
          areaElements.current[areaIndex] = element;
        }}
        targetRef={(element) => {
          targetButtons.current[areaIndex] = element;
        }}
        onPlace={() => {
          placeHeld(area.place);
        }}
      >
        {placed.map(({ item, index }) => (
          <li key={item.text}>
            {revealed ? (
              <span className="drag-drop__item">
                <ItemContent item={item} />
              </span>
            ) : (
              <ItemButton
                item={item}
                held={held === index}
                buttonRef={(element) => {
                  itemButtons.current[index] = element;
                }}
                onPress={() => {
                  pressItem(index);
                }}
                onDrop={(x, y) => {
                  dropAt(index, x, y);
                }}
              />
            )}
          </li>
        ))}
      </Area>
    );
  }

  function cancelOnEscape(event: KeyboardEvent) {
    if (event.key !== "Escape" || held === undefined) return;
    event.preventDefault();
    const index = held;
    setHeld(undefined);
    setMessage(text.cancelled);
    focusNext.current = () => itemButtons.current[index] ?? null;
  }

  return (
    // Escape is caught here, around the items and groups it applies to; the
    // buttons inside are what take focus.
    <div className="drag-drop__body" onKeyDown={cancelOnEscape}>
      <div id={answerId} className="drag-drop__areas">
        {renderArea(tray, 0)}
        <div className="drag-drop__groups">
          {groupAreas.map((area, n) => renderArea(area, n + 1))}
        </div>
      </div>
      <div className="drag-drop__controls">
        <ShowHideButton
          shown={revealed}
          controls={answerId}
          show={ui.slides.reveal.show}
          hide={ui.slides.reveal.hide}
          onToggle={() => {
            setHeld(undefined);
            setMessage(revealed ? text.hidden : text.revealed);
            setRevealed(!revealed);
          }}
        />
        <button
          ref={startAgainButton}
          type="button"
          className="button button--secondary"
          onClick={() => {
            setPlaces(items.map(() => undefined));
            setHeld(undefined);
            setRevealed(false);
            setMessage(text.restarted);
          }}
        >
          {text.startAgain}
        </button>
      </div>
      {/* Last, so a longer message never moves anything above it. */}
      <p className="slide__text drag-drop__status" role="status">
        {message}
      </p>
    </div>
  );
}

/** "Still to sort" or one group: its name, its "Put in" button and its items. */
function Area({
  id,
  name,
  tray,
  target,
  canPlace,
  areaRef,
  targetRef,
  onPlace,
  children,
}: {
  readonly id: string;
  readonly name: string;
  readonly tray: boolean;
  /** The words on the button that places the picked-up item here. */
  readonly target: string;
  readonly canPlace: boolean;
  readonly areaRef: (element: HTMLElement | null) => void;
  readonly targetRef: (element: HTMLButtonElement | null) => void;
  readonly onPlace: () => void;
  readonly children: ReactNode;
}) {
  return (
    <div
      ref={areaRef}
      className={
        tray ? "drag-drop__area drag-drop__area--tray" : "drag-drop__area"
      }
      role="group"
      aria-labelledby={id}
    >
      <h3 id={id} className="drag-drop__name">
        {name}
      </h3>
      <button
        ref={targetRef}
        type="button"
        className="button button--secondary drag-drop__target"
        disabled={!canPlace}
        onClick={onPlace}
      >
        {target}
      </button>
      <ul className="drag-drop__items">{children}</ul>
    </div>
  );
}

function ItemButton({
  item,
  held,
  buttonRef,
  onPress,
  onDrop,
}: {
  readonly item: Item;
  readonly held: boolean;
  readonly buttonRef: (element: HTMLButtonElement | null) => void;
  readonly onPress: () => void;
  readonly onDrop: (x: number, y: number) => void;
}) {
  const drag = usePointerDrag(onDrop);
  const { offset } = drag;
  return (
    <button
      ref={buttonRef}
      type="button"
      className={
        offset === null
          ? "drag-drop__item"
          : "drag-drop__item drag-drop__item--dragging"
      }
      style={
        offset === null
          ? undefined
          : {
              transform: `translate(${String(offset.x)}px, ${String(offset.y)}px)`,
            }
      }
      aria-pressed={held}
      {...drag.handlers}
      onClick={(event) => {
        if (!drag.isDragClick(event)) onPress();
      }}
    >
      <ItemContent item={item} />
    </button>
  );
}

function ItemContent({ item }: { readonly item: Item }) {
  const { image } = item;
  // A picture that fails is left out: the item's words still name it.
  const [failed, setFailed] = useState(false);
  return (
    <>
      {image !== undefined && !failed && (
        <img
          className="drag-drop__picture"
          src={image.src}
          srcSet={image.variants === undefined ? undefined : srcSet(image)}
          sizes={IMAGE_SIZES}
          width={image.width}
          height={image.height}
          alt={image.alt}
          draggable={false}
          onError={() => {
            setFailed(true);
          }}
        />
      )}{" "}
      <span className="drag-drop__text">{item.text}</span>
    </>
  );
}

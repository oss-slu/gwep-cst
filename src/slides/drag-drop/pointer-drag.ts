import { useRef, useState, type MouseEvent, type PointerEvent } from "react";

/** How far, in CSS pixels, a press must move before it counts as a drag. */
export const DRAG_THRESHOLD = 8;

interface Offset {
  readonly x: number;
  readonly y: number;
}

/**
 * Dragging with a mouse, pen or finger, through the browser's own pointer
 * events: an extra to pressing the item, never the only way. A press that
 * moves less than DRAG_THRESHOLD stays a click. On release after a drag,
 * `onDrop` gets the point where the pointer was let go; the click the
 * browser then sends is ignored, so the drag does not also pick the item up.
 */
export function usePointerDrag(onDrop: (x: number, y: number) => void) {
  const start = useRef<{ id: number; x: number; y: number } | null>(null);
  const dragged = useRef(false);
  const [offset, setOffset] = useState<Offset | null>(null);

  const end = () => {
    start.current = null;
    setOffset(null);
  };

  return {
    /** How far the item has been dragged, while it is being dragged. */
    offset,
    handlers: {
      onPointerDown(event: PointerEvent<HTMLElement>) {
        dragged.current = false;
        if (!event.isPrimary || event.button !== 0) return;
        start.current = {
          id: event.pointerId,
          x: event.clientX,
          y: event.clientY,
        };
        // A mouse's later moves go to whatever is under it, and the first
        // move of a quick drag is often already outside the item: capture
        // them. A finger or pen is captured by the browser already, and
        // capturing it again can stop a tap from becoming a click.
        if (event.pointerType === "mouse") {
          event.currentTarget.setPointerCapture(event.pointerId);
        }
      },
      onPointerMove(event: PointerEvent<HTMLElement>) {
        const from = start.current;
        if (from?.id !== event.pointerId) return;
        const x = event.clientX - from.x;
        const y = event.clientY - from.y;
        if (!dragged.current && Math.hypot(x, y) < DRAG_THRESHOLD) return;
        dragged.current = true;
        setOffset({ x, y });
      },
      onPointerUp(event: PointerEvent<HTMLElement>) {
        const wasDrag = start.current !== null && dragged.current;
        end();
        if (wasDrag) onDrop(event.clientX, event.clientY);
      },
      onPointerCancel() {
        dragged.current = false;
        end();
      },
    },
    /**
     * True for the click that ends a drag. Clicks from the keyboard
     * (`detail` 0) always count.
     */
    isDragClick(event: MouseEvent) {
      return dragged.current && event.detail > 0;
    },
  };
}

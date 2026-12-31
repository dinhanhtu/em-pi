import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useStoredText } from "../hooks.ts";

const SIZE = 52;
const MARGIN = 14;
const DRAG_PX = 8;

/** "r:120" — the side it rests on and how far its bottom edge is above the screen's. */
function parse(saved: string): { side: "l" | "r"; bottom: number } | null {
  const m = /^([lr]):(\d+)$/.exec(saved);
  return m ? { side: m[1] as "l" | "r", bottom: Number(m[2]) } : null;
}

/** Keeps it clear of the top bar and inside the screen if the window got smaller since it was placed. */
const clampBottom = (bottom: number): number => Math.max(8, Math.min(bottom, window.innerHeight - SIZE - 72));

/**
 * Lets the bubble be dragged out of the way of a composer or a Send button; it lets go on the nearer side and remembers
 * the place per `key` (the tab screens and the other screens have different bars, so each keeps its own).
 * `style` is empty until the bubble has been moved, so its CSS default follows the bars; `side` is the side it is on now
 * (`defaultSide` is the CSS default), which the caller uses to move other floating chips out of its column.
 */
export function useBubbleDrag(key: string, defaultSide: "l" | "r") {
  const [saved, save] = useStoredText(key, "");
  const [live, setLive] = useState<{ x: number; bottom: number } | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const moved = useRef(false);
  const rest = parse(saved);
  const side = live ? (live.x < window.innerWidth / 2 ? "l" : "r") : rest?.side ?? defaultSide;

  let style: CSSProperties = {};
  if (live) style = { left: live.x - SIZE / 2, right: "auto", bottom: live.bottom };
  else if (rest) {
    const edge = rest.side === "l" ? { left: `calc(${MARGIN}px + var(--safe-left))`, right: "auto" } : { right: `calc(${MARGIN}px + var(--safe-right))`, left: "auto" };
    style = { ...edge, bottom: clampBottom(rest.bottom) };
  }

  const place = (e: PointerEvent) => ({ x: e.clientX, bottom: clampBottom(window.innerHeight - e.clientY - SIZE / 2) });
  const handlers = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      start.current = { x: e.clientX, y: e.clientY };
      moved.current = false;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent) {
      const from = start.current;
      if (!from) return;
      if (!moved.current && Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_PX) return;
      moved.current = true;
      setLive(place(e));
    },
    onPointerUp(e: PointerEvent) {
      start.current = null;
      if (!moved.current) return;
      const { x, bottom } = place(e);
      save(`${x < window.innerWidth / 2 ? "l" : "r"}:${Math.round(bottom)}`);
      setLive(null);
    },
    onPointerCancel() {
      start.current = null;
      setLive(null);
    },
  };
  /** True once for the click a drag ends with, so letting go does not also open the sheet. */
  const dragged = (): boolean => {
    const was = moved.current;
    moved.current = false;
    return was;
  };
  return { style, side, handlers, dragged };
}

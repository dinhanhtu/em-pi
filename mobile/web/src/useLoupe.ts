import { useEffect, useRef, useState } from "react";
import { parseAnsi } from "./ansi.ts";
import { around, locate, splitLines } from "./loupe.ts";
import type { Span } from "./ansi.ts";

export interface LoupeView {
  y: number; // where the finger is, in viewport pixels
  rows: Span[][];
  focus: number; // which of `rows` is under the finger
  col: number;
}

const HOLD_MS = 350;
const SLOP = 10; // a finger that moves further than this before the hold is scrolling

/** The character offset under a viewport point, within `box`'s text; null when the browser cannot tell. */
function offsetAt(box: HTMLElement, x: number, y: number): number | null {
  const doc = document as Document & {
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
  };
  let node: Node | null = null;
  let offset = 0;
  if (doc.caretRangeFromPoint) {
    const r = doc.caretRangeFromPoint(x, y);
    node = r?.startContainer ?? null;
    offset = r?.startOffset ?? 0;
  } else if (doc.caretPositionFromPoint) {
    const p = doc.caretPositionFromPoint(x, y);
    node = p?.offsetNode ?? null;
    offset = p?.offset ?? 0;
  }
  if (!node || !box.contains(node)) return null;
  const range = document.createRange();
  range.setStart(box, 0);
  range.setEnd(node, offset);
  return range.toString().length;
}

/**
 * Holding a finger on the screen text shows a magnified strip of the lines around it, centred on the character under
 * the finger and following it; lifting hides it. Moving before the hold is up is an ordinary scroll. While it shows, the
 * page does not scroll and the system's text selection does not start.
 */
export function useLoupe(box: React.RefObject<HTMLElement | null>, text: string): LoupeView | null {
  const [view, setView] = useState<LoupeView | null>(null);
  const latest = useRef(text);
  latest.current = text;
  const cache = useRef<{ text: string; lines: Span[][] } | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let start: { x: number; y: number } | null = null;
    let active = false;

    const show = (x: number, y: number) => {
      const offset = offsetAt(el, x, y);
      if (offset === null) return;
      const t = latest.current;
      if (cache.current?.text !== t) cache.current = { text: t, lines: splitLines(parseAnsi(t)) };
      const { line, col } = locate(el.textContent ?? "", offset);
      const { rows, focus } = around(cache.current.lines, line);
      setView({ y, rows, focus, col });
    };
    const end = () => {
      clearTimeout(timer);
      start = null;
      active = false;
      setView(null);
    };
    const onStart = (e: TouchEvent) => {
      end();
      if (e.touches.length !== 1) return;
      const { clientX: x, clientY: y } = e.touches[0]!;
      start = { x, y };
      timer = setTimeout(() => {
        active = true;
        navigator.vibrate?.(8);
        show(x, y);
      }, HOLD_MS);
    };
    const onMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t || !start) return;
      if (!active) {
        if (Math.hypot(t.clientX - start.x, t.clientY - start.y) > SLOP) end();
        return;
      }
      e.preventDefault(); // stops the scroll that would otherwise follow the finger
      show(t.clientX, t.clientY);
    };
    const hold = (e: Event) => {
      if (active || start) e.preventDefault(); // a long press would open the selection handles or a context menu
    };
    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    el.addEventListener("contextmenu", hold);
    el.addEventListener("selectstart", hold);
    return () => {
      end();
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
      el.removeEventListener("contextmenu", hold);
      el.removeEventListener("selectstart", hold);
    };
  }, [box]);

  return view;
}

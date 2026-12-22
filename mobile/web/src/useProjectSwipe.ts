import { useEffect, useRef } from "react";
import { swipeStep } from "./swipeProject.ts";

/** Where a drag must not count as a swipe: text being typed or selected, code, and anything that scrolls sideways itself (the chip rows). */
function sidewaysHere(el: Element | null): boolean {
  for (let n = el; n && n !== document.body; n = n.parentElement) {
    if (n.matches("input, textarea, select, pre, code, [contenteditable]")) return true;
    const x = getComputedStyle(n).overflowX;
    if ((x === "auto" || x === "scroll") && n.scrollWidth > n.clientWidth) return true;
  }
  return false;
}

/**
 * Calls `onStep(+1 | -1)` when a finger swipes left or right across the screen's content; off while `enabled` is false.
 * `within` is the area that counts: the Panes list scrolls in `main.content`, a pane page has its own scrolling box inside `.pane`.
 */
export function useProjectSwipe(enabled: boolean, onStep: (step: 1 | -1) => void, within = "main.content"): void {
  const latest = useRef(onStep);
  latest.current = onStep;
  useEffect(() => {
    if (!enabled) return;
    let from: { x: number; y: number; at: number } | null = null;
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      const target = e.target instanceof Element ? e.target : null;
      from = e.touches.length === 1 && t && target?.closest(within) && !sidewaysHere(target) ? { x: t.clientX, y: t.clientY, at: Date.now() } : null;
    };
    const end = (e: TouchEvent) => {
      const t = e.changedTouches[0];
      const began = from;
      from = null;
      if (!began || !t || window.getSelection()?.toString()) return;
      const step = swipeStep(t.clientX - began.x, t.clientY - began.y, Date.now() - began.at, began.x, window.innerWidth);
      if (step !== 0) latest.current(step);
    };
    const cancel = () => { from = null; };
    addEventListener("touchstart", start, { passive: true });
    addEventListener("touchend", end, { passive: true });
    addEventListener("touchcancel", cancel, { passive: true });
    return () => {
      removeEventListener("touchstart", start);
      removeEventListener("touchend", end);
      removeEventListener("touchcancel", cancel);
    };
  }, [enabled, within]);
}

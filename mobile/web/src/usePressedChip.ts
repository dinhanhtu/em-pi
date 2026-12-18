import { useEffect, useRef } from "react";
import { scrollLeftToShow } from "./chipScroll.ts";

/**
 * A row of chips that scrolls sideways starts at its left edge each time the screen is shown again, so the chip picked
 * before leaving sat out of sight on a phone. Only the row moves: the page keeps its own scroll place.
 */
export function usePressedChipInView(pressedKey: string | null, ready: boolean) {
  const row = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = row.current;
    const chip = el?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!el || !chip || !ready) return;
    const chipLeft = chip.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft;
    const to = scrollLeftToShow(el.clientWidth, el.scrollWidth, el.scrollLeft, chipLeft, chip.offsetWidth);
    if (to !== null) el.scrollLeft = to;
  }, [pressedKey, ready]);
  return row;
}

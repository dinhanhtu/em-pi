import { useEffect, useRef } from "react";

/**
 * Where a sideways-scrolling chip row must scroll to bring a chip into view, or null when it is already fully shown.
 * `chipLeft` is measured in the row's scrolled content, not on screen.
 */
export function scrollLeftToShow(width: number, scrollWidth: number, scrollLeft: number, chipLeft: number, chipWidth: number): number | null {
  if (chipLeft >= scrollLeft && chipLeft + chipWidth <= scrollLeft + width) return null;
  const centred = chipLeft + chipWidth / 2 - width / 2;
  return Math.max(0, Math.min(centred, scrollWidth - width));
}

/**
 * A row of chips that scrolls sideways starts at its left edge each time the screen is shown again, so the chip picked
 * before leaving sat out of sight on a phone. Only the row moves: the page keeps its own scroll place.
 */
export function usePressedChipInView<T extends HTMLElement>(pressedKey: string | null, ready: boolean) {
  const row = useRef<T | null>(null);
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

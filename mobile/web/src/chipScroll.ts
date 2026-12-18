/**
 * Where a sideways-scrolling chip row must scroll to bring a chip into view, or null when it is already fully shown.
 * `chipLeft` is measured in the row's scrolled content, not on screen.
 */
export function scrollLeftToShow(width: number, scrollWidth: number, scrollLeft: number, chipLeft: number, chipWidth: number): number | null {
  if (chipLeft >= scrollLeft && chipLeft + chipWidth <= scrollLeft + width) return null;
  const centred = chipLeft + chipWidth / 2 - width / 2;
  return Math.max(0, Math.min(centred, scrollWidth - width));
}
